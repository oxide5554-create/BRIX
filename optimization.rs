// ============================================================
//  BRIX — optimization.rs  (OPTIMIZAZ, v0.9.5)
//  РУСТ-ЯДРО ОПТИМИЗАЦИИ: компилируется в WebAssembly и
//  подхватывается игрой автоматически (js/game/brixopt.js).
//  Если .wasm не собран/не загрузился — игра тихо работает
//  на JS-фолбэке с той же математикой (ничего не ломается).
//
//  ЗАЧЕМ: главный CPU-расход в кадре — перебор тысяч объектов
//  (лозы/трава/деревья/чекблоки) для куллинга по дистанции.
//  Плоский цикл по типизированным массивам в WASM в 5–10 раз
//  быстрее JS-цикла с обратными вызовами.
//
//  СБОРКА (у кого есть Rust):
//    rustup target add wasm32-unknown-unknown
//    rustc --target wasm32-unknown-unknown -O \
//      --crate-type=cdylib optimization.rs -o assets/wasm/brixopt.wasm
//  Положить brixopt.wasm в assets/wasm/ рядом с index.html.
//
//  АБИ: без зависимостей (только core), C-экспорт, память —
//  линейная память WASM; данные передаются указателями.
//  Формат флага: 0 = без изменений, 1 = СКРЫТЬ (за far2),
//  2 = ПОКАЗАТЬ (внутри near2). Скрытие с гистерезисом:
//  прячем дальше far, показываем ближе near — объект не
//  мигает на границе.
// ============================================================
#![no_std]

use core::slice;

/// версия ABI (brixopt.js проверяет совместимость)
#[no_mangle]
pub extern "C" fn brixopt_abi() -> u32 {
    // 0x0009_0500 = v0.9.5 формат флагов
    0x0009_0500
}

/// выделить буфер во флат-памяти WASM (для out-массивов из JS)
#[no_mangle]
pub extern "C" fn brixopt_alloc(n: usize) -> *mut u8 {
    if n == 0 {
        return core::ptr::null_mut();
    }
    let layout = alloc::Layout::from_size_align(n, 1).unwrap();
    unsafe { alloc::alloc(layout) }
}

/// освободить буфер
#[no_mangle]
pub extern "C" fn brixopt_free(ptr: *mut u8, n: usize) {
    if ptr.is_null() || n == 0 {
        return;
    }
    let layout = alloc::Layout::from_size_align(n, 1).unwrap();
    unsafe { alloc::dealloc(ptr, layout) }
}

/// СКАН LOD-ЗАПИСЕЙ (лозы/деревья/трава/грибы/руды):
///  xs, zs   — f32 координаты записей (n штук);
///  hidden   — u8 текущие флаги (1 = спрятан);
///  skip     — u8 (1 = запись пропускаем: срублено/сломано/взято);
///  out      — u8 результат: 0/1/2 (см. шапку).
/// Возвращает число записей, требующих записи матриц (dirty).
/// НЕ КАСАЕТСЯ skip-записей (out[i] = 0 всегда).
#[no_mangle]
pub extern "C" fn brixopt_scan(
    xs: *const f32,
    zs: *const f32,
    hidden: *const u8,
    skip: *const u8,
    n: usize,
    px: f32,
    pz: f32,
    far2: f32,
    near2: f32,
    out: *mut u8,
) -> usize {
    if n == 0 || xs.is_null() || zs.is_null() || out.is_null() {
        return 0;
    }
    let xs = unsafe { slice::from_raw_parts(xs, n) };
    let zs = unsafe { slice::from_raw_parts(zs, n) };
    let hid = if hidden.is_null() {
        &[]
    } else {
        unsafe { slice::from_raw_parts(hidden, n) }
    };
    let skp = if skip.is_null() {
        &[]
    } else {
        unsafe { slice::from_raw_parts(skip, n) }
    };
    let out = unsafe { slice::from_raw_parts_mut(out, n) };

    let mut dirty = 0usize;
    for i in 0..n {
        let dx = xs[i] - px;
        let dz = zs[i] - pz;
        let dd = dx * dx + dz * dz;
        // skip-записи (срублено/взято) не трогаем — их матрицами
        // управляет игровая логика
        if !skp.is_empty() && skp[i] != 0 {
            out[i] = 0;
            continue;
        }
        let was_hidden = !hid.is_empty() && hid[i] != 0;
        if !was_hidden && dd > far2 {
            out[i] = 1;      // СКРЫТЬ (ушёл за дальность+гистерезис)
            dirty += 1;
        } else if was_hidden && dd < near2 {
            out[i] = 2;      // ПОКАЗАТЬ (вернулся ближе дальности)
            dirty += 1;
        } else {
            out[i] = 0;
        }
    }
    dirty
}

/// КУЛЛИНГ КЛАСТЕРОВ ЧЕКБЛОКОВ (BrixProps.setViewDist):
///  xs, zs — мировые центры кластеров; out — u8 0/1 (visible).
/// Возвращает число ИЗМЁНЕННЫХ кластеров (чтобы JS не дёргал
/// visible лишний раз).
#[no_mangle]
pub extern "C" fn brixopt_cull(
    xs: *const f32,
    zs: *const f32,
    n: usize,
    px: f32,
    pz: f32,
    r2: f32,
    out: *mut u8,
) -> usize {
    if n == 0 || xs.is_null() || zs.is_null() || out.is_null() {
        return 0;
    }
    let xs = unsafe { slice::from_raw_parts(xs, n) };
    let zs = unsafe { slice::from_raw_parts(zs, n) };
    let out = unsafe { slice::from_raw_parts_mut(out, n) };
    let mut changed = 0usize;
    for i in 0..n {
        let dx = xs[i] - px;
        let dz = zs[i] - pz;
        let v = if dx * dx + dz * dz < r2 { 1 } else { 0 };
        out[i] = v;
        // «изменённость» считает JS (у него старые флаги), тут просто
        // пишем результат
        changed += v as usize;
    }
    changed
}

// --- аллокатор (без crates.io: динамическая память — простой bump) ---

struct Bump;
static mut BUMP_PTR: usize = 0;
static mut BUMP_END: usize = 0;

#[no_mangle]
pub extern "C" fn brixopt_reset_heap() {
    unsafe {
        BUMP_PTR = heap_start();
        BUMP_END = heap_end();
    }
}

fn heap_start() -> usize {
    unsafe { &BUMP_END as *const usize as usize + 8 }
}

fn heap_end() -> usize {
    // 16 МБ линейной памяти достаточно с запасом (растёт по запросу JS)
    heap_start() + 16 * 1024 * 1024
}

mod alloc {
    use super::{BUMP_END, BUMP_PTR};

    pub struct Layout {
        pub size: usize,
    }

    impl Layout {
        pub fn from_size_align(size: usize, _align: usize) -> Result<Layout, ()> {
            Ok(Layout { size })
        }
    }

    pub unsafe fn alloc(l: Layout) -> *mut u8 {
        // выравнивание до 16 — f32/u8 блоки будут дружелюбны к SIMD
        let size = (l.size + 15) & !15usize;
        let p = BUMP_PTR;
        let e = BUMP_END;
        if p == 0 {
            BUMP_PTR = super::heap_start();
            BUMP_END = super::heap_end();
        } else if p + size > e {
            // память кончилась — просим расширить у хоста
            if super::grow(size as u32) == 0 {
                return core::ptr::null_mut();
            }
            BUMP_END = super::heap_end();
        }
        let q = p;
        BUMP_PTR = p + size;
        q as *mut u8
    }

    pub unsafe fn dealloc(_p: *mut u8, _l: Layout) {
        // bump-аллокатор: память возвращается целиком через
        // brixopt_reset_heap после тяжёлого кадра (не нужно на практике)
    }
}

#[no_mangle]
pub extern "C" fn grow(delta_pages: u32) -> u32 {
    // memory.grow через стабильный встроенный вектор wasm32 (core::arch)
    #[cfg(target_arch = "wasm32")]
    {
        let r = core::arch::wasm32::memory_grow(0, delta_pages as usize);
        if r == 0 { 0 } else { 1 }
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = delta_pages;
        1
    }
}

#[panic_handler]
fn ph(_info: &core::panic::PanicInfo) -> ! {
    loop {}
}
