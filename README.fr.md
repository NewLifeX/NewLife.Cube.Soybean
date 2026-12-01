# NewLife.Cube.Soybean - thème Vue 3 + Soybean Admin + Element Plus + Vite 7 pour NewLife.Cube

![Nuget](https://img.shields.io/nuget/v/newlife.cube.soybean?logo=nuget)
![Nuget (with prereleases)](https://img.shields.io/nuget/vpre/newlife.cube.soybean?label=dev%20nuget&logo=nuget)
![GitHub License](https://img.shields.io/github/license/NewLifeX/NewLife.Cube.Soybean?logo=github)

<!-- lang:start -->
🌐 [English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [日本語](README.ja.md) | [Português](README.pt.md) | [Русский](README.ru.md) | [한국어](README.ko.md) | [العربية](README.ar.md)
<!-- lang:end -->

Le **thème Soybean** pour l'interface Web API de troisième génération de Cube (NewLife.Cube), distribué comme package NuGet et dépôt indépendants. Basé sur **Vue 3 + Soybean Admin + Element Plus + Vite 7**, il rend des listes et formulaires pilotés par les métadonnées et respecte la spécification de conception des thèmes Cube.

## Points forts

- Prêt à l'emploi : référencez le package NuGet, exécutez `AddCube` + `UseCube` et la console d'administration intégrée est disponible ; aucun fichier front-end physique n'est nécessaire.
- Piloté par les métadonnées : listes, formulaires, recherche et détails sont rendus depuis `meta` ; ajouter une entité ne demande aucun travail front-end.
- Cœur npm partagé : utilise `@newlifex/cube` pour l'API, la logique de page, le mapping des champs et l'authentification ; le cœur est partagé par tous les thèmes Cube.
- Changement de thème : Cube détecte automatiquement les packages de thème référencés ; basculez via le réglage `SpaSkin`.

## Démarrage rapide

Référencez `NewLife.Cube` et `NewLife.Cube.Soybean`, puis démarrez l'hôte :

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

## Développement local

Démarrez le backend de démonstration et le serveur Vite :

```bash
# backend (SQLite, http://localhost:7116)
dotnet run --project CubeDemo/SoybeanCubeDemo.csproj

# frontend (http://localhost:9527)
cd NewLife.Cube.Soybean/web
pnpm install
pnpm dev
```

### Canal de frontière local

.NET : `dotnet build 魔方Soybean.slnx -p:UseLocalNewLifeSource=true` utilise les sources voisines `../NewLife.Cube`. npm : `pnpm link:local` / `pnpm unlink:local` bascule vers `../NewLife.Cube/packages/cube` et inversement.

## Build et tests

Construisez le front-end, exécutez les vérifications et packez le NuGet :

```bash
cd NewLife.Cube.Soybean/web
pnpm build
pnpm test:unit

dotnet build 魔方Soybean.slnx -c Release
dotnet pack NewLife.Cube.Soybean/NewLife.Cube.Soybean.csproj -c Release -o out
```

## Publication

La CI construit le front-end, intègre `wwwroot` dans la DLL, puis publie `NewLife.Cube.Soybean` sur NuGet.

## Dépôts associés

| Dépôt | Description |
| --- | --- |
| [NewLife.Cube](https://github.com/NewLifeX/NewLife.Cube) | Cœur de Cube, package npm `@newlifex/cube` et spécification des thèmes. |
| [NewLife.Cube.React](https://github.com/NewLifeX/NewLife.Cube.React) | Thème React (React 19 + Ant Design). |
| [NewLife.Cube.ArcoVue](https://github.com/NewLifeX/NewLife.Cube.ArcoVue) | Thème Arco Design Vue. |
| [NewLife.Cube.Soybean](https://github.com/NewLifeX/NewLife.Cube.Soybean) | Thème Soybean Admin. |

## License

MIT
