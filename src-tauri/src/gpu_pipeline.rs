use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct GpuAdapterInfo {
    pub name: String,
    pub backend: String,
    pub device_type: String,
    pub supports_4k_zero_copy: bool,
}

/// Probes the Windows DX12 / Vulkan hardware adapter via wgpu for 4K/8K LUT & transition compositing.
pub fn probe_gpu_adapter() -> GpuAdapterInfo {
    let instance = wgpu::Instance::new(wgpu::InstanceDescriptor {
        backends: wgpu::Backends::DX12 | wgpu::Backends::VULKAN,
        ..Default::default()
    });

    match pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
        power_preference: wgpu::PowerPreference::HighPerformance,
        compatible_surface: None,
        force_fallback_adapter: false,
    })) {
        Some(adapter) => {
            let info = adapter.get_info();
            GpuAdapterInfo {
                name: info.name,
                backend: format!("{:?}", info.backend),
                device_type: format!("{:?}", info.device_type),
                supports_4k_zero_copy: true,
            }
        }
        None => GpuAdapterInfo {
            name: "Software Fallback".to_string(),
            backend: "CPU".to_string(),
            device_type: "Cpu".to_string(),
            supports_4k_zero_copy: false,
        },
    }
}
