using System.ComponentModel;
using NewLife.Configuration;
using XCode.Configuration;

namespace NewLife.Cube;

/// <summary>Soybean skin settings</summary>
/// <remarks>Source text is English; translations live in Locales/*.yml and are resolved per request language.</remarks>
[DisplayName("Soybean skin settings")]
[Description("Soybean skin specific settings, stored in the parameter dictionary")]
[Config("Soybean")]
public class SoybeanSetting : Config<SoybeanSetting>
{
    /// <summary>Point to the parameter dictionary table</summary>
    static SoybeanSetting() => Provider = new DbConfigProvider { UserId = 0, Category = "Soybean" };

    /// <summary>Default theme. light - light mode; dark - dark mode; system - follow the browser preference</summary>
    [Description("Default theme. light - light mode; dark - dark mode; system - follow the browser preference")]
    [Category("Appearance")]
    public String DefaultTheme { get; set; } = "system";
}
