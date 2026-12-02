# NewLife.Cube.Soybean - 魔方 Vue 3 + Soybean Admin + Element Plus + Vite 7 皮肤

![Nuget](https://img.shields.io/nuget/v/newlife.cube.soybean?logo=nuget)
![Nuget (with prereleases)](https://img.shields.io/nuget/vpre/newlife.cube.soybean?label=dev%20nuget&logo=nuget)
![GitHub License](https://img.shields.io/github/license/NewLifeX/NewLife.Cube.Soybean?logo=github)

<!-- lang:start -->
🌐 [English](README.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [日本語](README.ja.md) | [Français](README.fr.md) | [Português](README.pt.md) | [Русский](README.ru.md) | [한국어](README.ko.md) | [العربية](README.ar.md)
<!-- lang:end -->

魔方（NewLife.Cube）第三代 WebAPI 前端的 **Soybean 皮肤**，独立 NuGet 包 + 独立仓库。基于 **Vue 3 + Soybean Admin + Element Plus + Vite 7**，由后端字段元数据驱动列表与表单，符合魔方皮肤设计规范。

## 亮点

- 开箱即用：引用 NuGet 包，`AddCube` + `UseCube` 后即可获得完整管理后台，构建产物嵌入 DLL，无物理文件依赖。
- 字段元数据驱动：列表、表单、搜索与详情全部由后端 `meta` 动态渲染，新增实体无需前端开发。
- 共享 npm 核心：基于 `@newlifex/cube` 的 API、页面逻辑、字段映射与认证，多皮肤共享框架无关核心。
- 完整的第三代功能面：密码/短信/邮箱登录、MFA、OAuth、注册/激活/找回密码、个人中心与安全中心、多标签外壳、拼音菜单搜索、通知、列偏好、图表、导入导出、树形列表、全量 ItemType 表单控件、用户详情关联 Tab 与 AI 助手。
- 多皮肤切换：魔方自动发现已引用的皮肤包，通过 `SpaSkin` 设置切换。

## 快速开始

引用 `NewLife.Cube` 与 `NewLife.Cube.Soybean`，启动宿主即可：

```bash
dotnet add package NewLife.Cube
dotnet add package NewLife.Cube.Soybean
```

```csharp
services.AddCube();

var app = builder.Build();
app.UseCube(app.Environment);
app.MapControllers();
app.Run();
```

## 本地开发

同时启动演示后端与 Vite 开发服务器：

```bash
# backend (SQLite, http://localhost:7116)
dotnet run --project CubeDemo/SoybeanCubeDemo.csproj

# frontend (http://localhost:9527)
cd NewLife.Cube.Soybean/web
pnpm install
pnpm dev
```

### 本地边界通道

.NET：`dotnet build 魔方Soybean.slnx -p:UseLocalNewLifeSource=true` 切到同级 `../NewLife.Cube` 源码。npm：`pnpm link:local` / `pnpm unlink:local` 在 `../NewLife.Cube/packages/cube` 与发布版之间切换。

## 构建与测试

构建前端、运行检查并打包 NuGet：

```bash
cd NewLife.Cube.Soybean/web
pnpm build
pnpm test:unit

dotnet build 魔方Soybean.slnx -c Release
dotnet pack NewLife.Cube.Soybean/NewLife.Cube.Soybean.csproj -c Release -o out
```

## 发布

CI 先构建前端并把 `wwwroot` 嵌入 DLL，再打包发布 `NewLife.Cube.Soybean` 到 NuGet。

## 相关仓库

| 仓库 | 说明 |
| --- | --- |
| [NewLife.Cube](https://github.com/NewLifeX/NewLife.Cube) | 魔方核心、共享 npm 包 `@newlifex/cube` 与皮肤设计规范。 |
| [NewLife.Cube.React](https://github.com/NewLifeX/NewLife.Cube.React) | React 皮肤（React 19 + Ant Design）。 |
| [NewLife.Cube.ArcoVue](https://github.com/NewLifeX/NewLife.Cube.ArcoVue) | Arco Design Vue 皮肤。 |
| [NewLife.Cube.Soybean](https://github.com/NewLifeX/NewLife.Cube.Soybean) | Soybean Admin 皮肤。 |

## License

MIT
