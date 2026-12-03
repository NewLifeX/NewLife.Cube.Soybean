using NewLife.Cube;
using NewLife.Cube.Soybean;
using NewLife.Cube.Services;
using NewLife.Log;

XTrace.UseConsole();

var builder = WebApplication.CreateBuilder(args);
var services = builder.Services;

// 引入星尘，设置监控中间件
var star = services.AddStardust();
//TracerMiddleware.Tracer = star?.Tracer;

//services.AddHttpContextAccessor();

services.AddCubeFileStorage("Cube");

services.AddControllers();

services.AddCube();

// 本地演示默认开启 AI 助手（仅进程内生效、不写库），便于体验悬浮球与流式对话，同时供 E2E 验证真实配置链路
if (builder.Environment.IsDevelopment())
{
    CubeSetting.Current.AISwitch = true;
}


////注册短信服务（默认使用Cube的阿里云）
//services.AddSmsVerifyCode();

var app = builder.Build();

app.UseCube(builder.Environment);

app.UseAuthorization();

app.MapControllerRoute(name: "default", pattern: "{controller=Index}/{action=Index}/{id?}");
app.MapControllers();

// UseSoybean 必须在 MapControllers 之后，确保 API endpoint 优先匹配，SPA 回退兜底
app.UseSoybean(builder.Environment);

app.RegisterService("UserCenter", null, builder.Environment.EnvironmentName, "/cube/info");

app.Run();
