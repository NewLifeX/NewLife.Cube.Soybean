using NewLife.Cube.Extensions;

namespace NewLife.Cube.Soybean;

/// <summary>Soybean前端皮肤服务</summary>
public static class SoybeanService
{
    /// <summary>使用Soybean前端皮肤。UseCube 已自动发现并启用皮肤包，通常无需调用；本方法仅用于强制指定 Soybean 皮肤</summary>
    /// <param name="app"></param>
    /// <param name="env"></param>
    /// <returns></returns>
    public static WebApplication UseSoybean(this WebApplication app, IWebHostEnvironment env) => app.UseCubeSkin(env, "Soybean");
}
