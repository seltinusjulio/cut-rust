# RustCut — Rust Dynamic Plugin Architecture Specification

> **Target Platform:** Windows x64 (DX12 / Vulkan via `wgpu`)  
> **Package Format:** `.rcplug`  
> **ABI Version:** `1.0` (`RUSTCUT_ABI_MAJOR = 1`, `RUSTCUT_ABI_MINOR = 0`)

---

## 1. Design Goals & Execution Model

To maintain 4K/8K real-time performance and workstation stability on Windows while allowing third-party developers to distribute custom visual effects, color filters, and transitions, RustCut uses a **two-tier plugin architecture** distributed as a single `.rcplug` archive:

| Tier | Mechanism | Best For | Safety & Performance Profile |
| :--- | :--- | :--- | :--- |
| **Tier 1 (GPU-First)** | Declarative manifest + validated **WGSL** shaders | Color filters, LUT blends, glows, wipes, geometric transitions | Zero CPU-GPU readback; runs natively inside host `wgpu` DX12/Vulkan render graph; memory-safe via Naga shader validation. |
| **Tier 2 (Native Rust `cdylib`)** | Dynamically loaded Windows `.dll` (`libloading`) behind a strict **`#[repr(C)]` C-ABI** | Procedural transitions, multi-pass optical effects, CPU/GPU hybrid algorithms | Near-native speed; safe third-party Rust SDK (`rustcut-plugin-sdk`) hides all `unsafe` FFI and `catch_unwind` guards. |

### `.rcplug` Package Layout

A `.rcplug` file is a standard ZIP archive (or JSON manifest for lightweight browser/cross-platform visual presets) with deterministic structure:

```text
my-effect.rcplug
├── manifest.toml            # ID, semver, author, category, ABI version, param schema
├── bin/
│   └── plugin_x86_64.dll    # Optional Tier-2 Rust cdylib (Windows x64 MSVC)
├── shaders/
│   └── effect.wgsl          # Optional Tier-1 WGSL shader(s)
└── signature.ed25519        # Optional developer signature for trust verification
```

---

## 2. ABI Stability & Dynamic Loading Boundary

Rust does not guarantee a stable native ABI across compiler versions (`rustc`), so **passing `dyn Trait`, `String`, `Vec<T>`, or `Result<T, E>` directly across a `.dll` boundary is undefined behavior**. All cross-boundary types use `#[repr(C)]` with explicit sizes, fixed-layout slices, and host/plugin allocator separation.

### 2.1 Versioned Entry Point & VTable (`rustcut-plugin-abi`)

Every Tier-2 `.dll` exports a single C symbol (`rustcut_plugin_entry`):

```rust
pub const RUSTCUT_ABI_MAJOR: u32 = 1;
pub const RUSTCUT_ABI_MINOR: u32 = 0;

#[repr(C)]
#[derive(Copy, Clone)]
pub struct FfiSlice<T> {
    pub ptr: *const T,
    pub len: usize,
}

#[repr(C)]
#[derive(Copy, Clone)]
pub struct FfiSliceMut<T> {
    pub ptr: *mut T,
    pub len: usize,
}

#[repr(C)]
#[derive(Copy, Clone, PartialEq, Eq)]
pub enum PluginStatus {
    Ok = 0,
    InvalidArgument = 1,
    UnsupportedFormat = 2,
    AllocationFailed = 3,
    Panicked = 4,
    AbiMismatch = 5,
}

#[repr(C)]
#[derive(Copy, Clone, PartialEq, Eq)]
pub enum PluginKind {
    VisualEffect = 0,
    ColorFilter = 1,
    Transition = 2,
}

#[repr(C)]
pub struct PluginVTable {
    pub abi_major: u32,
    pub abi_minor: u32,
    pub kind: PluginKind,
    pub plugin_id: FfiSlice<u8>,       // UTF-8 static string
    pub create_instance: extern "C" fn(host: *const HostApi) -> *mut core::ffi::c_void,
    pub destroy_instance: extern "C" fn(instance: *mut core::ffi::c_void),
    pub describe_params: extern "C" fn(instance: *const core::ffi::c_void) -> FfiSlice<ParamSpecC>,
    pub prepare: extern "C" fn(
        instance: *mut core::ffi::c_void,
        spec: *const StreamSpecC,
    ) -> PluginStatus,
    pub render_cpu: extern "C" fn(
        instance: *mut core::ffi::c_void,
        ctx: *const RenderContextC,
        inputs: FfiSlice<CpuFrameViewC>,
        output: *mut CpuFrameMutC,
    ) -> PluginStatus,
    pub build_gpu_pass: extern "C" fn(
        instance: *mut core::ffi::c_void,
        ctx: *const RenderContextC,
        pass: *mut GpuPassRecorderC,
    ) -> PluginStatus,
}

/// Exported symbol discovered by `libloading::Library::get`
pub type PluginEntryFn = unsafe extern "C" fn() -> *const PluginVTable;
pub const PLUGIN_ENTRY_SYMBOL: &[u8] = b"rustcut_plugin_entry\0";
```

### 2.2 ABI Compatibility Rules

- **Major version mismatch** (`plugin.abi_major != host.abi_major`): Host refuses to load the plugin immediately and surfaces a user-readable diagnostic.
- **Minor version mismatch** (`plugin.abi_minor > host.abi_minor`): Host rejects newer plugins requiring unsupported host APIs; older minor versions remain backwards-compatible.
- **Allocator Isolation**: Anything allocated by the plugin (including instance state) MUST be freed by the plugin via `destroy_instance`. Frame pixel buffers and uniform scratch memory are always owned and freed by the host.

---

## 3. Safe Third-Party Developer SDK (`rustcut-plugin-sdk`)

Third-party developers never write `unsafe` code, raw pointers, or `extern "C"`. They depend on `rustcut-plugin-sdk`, implement a safe Rust trait, and invoke one export macro.

### 3.1 Core Safe Traits

```rust
pub struct RenderContext<'a> {
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub time_secs: f64,
    pub frame_index: u64,
    /// `0.0..=1.0` for transitions (already shaped by timeline easing curve), `0.0` otherwise.
    pub transition_progress: f32,
    pub params: &'a ParamValues,
}

pub enum ParamSpec {
    Float { id: &'static str, label: &'static str, min: f32, max: f32, default: f32 },
    Int   { id: &'static str, label: &'static str, min: i32, max: i32, default: i32 },
    Bool  { id: &'static str, label: &'static str, default: bool },
    Color { id: &'static str, label: &'static str, default_rgba: [f32; 4] },
}

pub trait RustCutPlugin: Send + Sync + 'static {
    const ID: &'static str;
    const KIND: PluginKind;

    fn new() -> Self;
    fn params(&self) -> &[ParamSpec];

    /// Called when timeline resolution, pixel format, or proxy scale changes.
    fn prepare(&mut self, _width: u32, _height: u32, _fps: f64) -> Result<(), PluginError> {
        Ok(())
    }

    /// Preferred GPU path: bind a validated WGSL shader + uniform bytes.
    fn record_gpu_pass(
        &self,
        _ctx: &RenderContext<'_>,
        _gpu: &mut GpuPassBuilder<'_>,
    ) -> Result<(), PluginError> {
        Err(PluginError::NotImplemented)
    }

    /// Fallback / CPU tile path: deterministic, allocation-free per-tile processing.
    /// `inputs` has 1 frame for Effect/Filter, or 2 frames `[from, to]` for Transition.
    fn render_cpu_tile(
        &self,
        _ctx: &RenderContext<'_>,
        _inputs: &[FrameSlice<'_>],
        _output: &mut FrameSliceMut<'_>,
    ) -> Result<(), PluginError> {
        Err(PluginError::NotImplemented)
    }
}
```

### 3.2 Automatic FFI & Panic-Safety Macro

```rust
/// Generates `#[no_mangle] pub extern "C" fn rustcut_plugin_entry()`
/// and wraps every callback in `std::panic::catch_unwind`.
#[macro_export]
macro_rules! export_rustcut_plugin {
    ($plugin_type:ty) => {
        // Every generated trampoline enforces:
        // 1. Null-pointer validation on all C pointers.
        // 2. `std::panic::catch_unwind(AssertUnwindSafe(|| ...))` so panics
        //    never unwind across FFI into the host.
        // 3. Conversion of `Err(_)` / panics into `PluginStatus::Panicked`.
    };
}
```

Because `params()` exposes declarative `ParamSpec` metadata, RustCut automatically renders precision numeric inputs, sliders, reset controls, and keyframeable animation curves inside the Inspector UI—keeping plugin code 100% decoupled from the UI layer.

---

## 4. High-Performance 4K/8K Rendering Pipeline

### 4.1 Zero-Copy GPU Path (Primary)

Copying a single 4K RGBA16F frame (`3840 × 2160 × 8 bytes ≈ 66 MB`) between GPU and CPU at 60fps requires ~7.9 GB/s per effect node. To eliminate this bottleneck:

1. **Host-Managed `wgpu` Render Graph**: All timeline video layers decode into DX12/Vulkan GPU textures owned by the host (`src-tauri/src/gpu_pipeline.rs`).
2. **Shader Pipeline Caching**: During `prepare()`, Tier-1 or Tier-2 plugins register their WGSL shader source via `HostApi::compile_wgsl_pipeline`. The host validates the shader with `naga` (rejecting out-of-bounds memory accesses, invalid workgroup sizes, or unsupported bindings) and caches the compiled `wgpu::ComputePipeline` / `RenderPipeline`.
3. **Uniform-Only Per-Frame Calls**: On each frame, `build_gpu_pass` receives only scalar metadata (`time_secs`, `transition_progress`, and parameter floats) and writes a tiny uniform buffer (`<= 4 KB`) plus a pass dispatch command—achieving **zero CPU-GPU pixel transfers** and sub-millisecond GPU pass overhead even at 8K.
4. **Transitions**: Transition plugins receive two bound texture slots (`@binding(0) tex_outgoing`, `@binding(1) tex_incoming`), `@binding(2) tex_output`, and `uniform.progress`, allowing arbitrary optical blends, directional wipes, or glitch shaders in a single GPU pass.

### 4.2 Allocation-Free Parallel CPU Path (Fallback)

For plugins requiring CPU execution:

- **Horizontal Tile Splitting**: The host partitions the output frame into cache-aligned horizontal bands (`64` rows per band) and dispatches `render_cpu_tile` across a dedicated `rayon` render thread pool.
- **Host-Owned Buffer Pool**: Pixel buffers (`RGBA8` for proxy preview, `RGBA16F` for 4K/8K master export) are reused from a lock-free host ring buffer so `render_cpu_tile` performs zero heap allocations per frame.
- **Proxy Resolution Awareness**: `RenderContext` supplies the active proxy dimensions (`1/4`, `1/2`, or `Full`). Spatial parameters (blur radius, chromatic shift, wipe feather) must scale relative to `ctx.height / 1080.0` so lightweight proxy preview matches the 4K/8K master export identically.

---

## 5. Stability, Fault Isolation & Safe Lifecycle

### 5.1 Panic Boundary & Circuit Breaker

- **FFI Panic Containment**: Every `extern "C"` wrapper catches Rust panics with `std::panic::catch_unwind`, returning `PluginStatus::Panicked`.
- **Execution Watchdog & Auto-Bypass**: The host measures per-frame execution time and tracks consecutive errors. If a plugin panics once or exceeds its render budget (e.g., `> 250ms` per frame for 5 consecutive frames during preview), the host trips a **circuit breaker**:
  - Marks the plugin instance as `Faulted`.
  - Passes the upstream frame through unmodified so playback and scrubbing stay responsive.
  - Displays a non-blocking warning in the Plugins panel without crashing the editor or risking unsaved `.rcproj` state.

### 5.2 Out-of-Process Worker Sandbox (Optional High-Isolation Mode)

While `catch_unwind` handles Rust panics, native C/Rust DLLs can still trigger OS-level faults (`STATUS_ACCESS_VIOLATION` / stack overflow) on Windows. For third-party unsigned DLLs, RustCut supports an **Out-of-Process Plugin Host (`rustcut-plugin-worker.exe`)**:

- Communicates with the main editor over a low-latency named pipe + shared memory ring buffer.
- Shares 4K/8K GPU textures zero-copy across process boundaries via DX12 `ID3D12Device::CreateSharedHandle` + keyed mutex synchronization.
- If an untrusted `.dll` segfaults, only the worker process exits; the main editor immediately respawns the worker or bypasses the faulty plugin with zero data loss.

### 5.3 Safe Dynamic Unloading & Hot-Reload Lifecycle

Unloading a `.dll` (`FreeLibrary`) while any thread holds a pointer to its code or static strings causes immediate crashes. The host enforces strict lifetime ordering via reference counting:

```text
1. Discover        Scan `<data_dir>/plugins/*.rcplug`, parse `manifest.toml`
2. Verify          Check Ed25519 signature (if signed) & SemVer ABI range
3. Load            `Arc<LoadedLibrary>` wraps `libloading::Library`
4. Handshake       Resolve `rustcut_plugin_entry`, validate `abi_major`/`abi_minor`
5. Instantiate     `create_instance(&HOST_API)` -> `PluginInstance { lib: Arc<LoadedLibrary>, ptr }`
6. Render Loop     Immutable/scoped render calls; `Arc` clone kept alive by active render jobs
7. Teardown        Remove from timeline graph -> Wait for in-flight CPU jobs +
                   `wgpu::Queue::on_submitted_work_done` -> `destroy_instance(ptr)`
8. Unload          Last `Arc<LoadedLibrary>` drops -> `libloading::Library` calls `FreeLibrary`
```

---

## 6. Summary of Safety Invariants

1. **No Rust ABI across `.dll` boundaries**: Strictly `#[repr(C)]` structs, `extern "C"` vtables, and explicit `abi_major.abi_minor` handshakes.
2. **Zero panics across FFI**: Mandatory `catch_unwind` inside every SDK-generated trampoline.
3. **Zero-copy GPU default**: Validated WGSL shaders inside the host `wgpu` graph keep 4K/8K previews at 60fps with full memory safety.
4. **Deterministic rendering**: Plugins are pure functions of `(frame_index, time_secs, params, inputs)` so timeline scrubbing, frame stepping, and multi-threaded export always produce identical frames.
5. **Graceful degradation**: Circuit-breaker pass-through and optional out-of-process DX12 shared-texture sandboxing ensure a broken third-party plugin can never crash RustCut or corrupt a user's project.
