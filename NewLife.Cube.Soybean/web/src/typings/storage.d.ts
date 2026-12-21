/** The storage namespace */
declare namespace StorageType {
  interface Session {
    /** The theme color */
    themeColor: string;
    // /**
    //  * the theme settings
    //  */
    // themeSettings: App.Theme.ThemeSetting;
  }

  interface Local {
    /** The i18n language */
    lang: App.I18n.LangType;
    /** The token */
    token: string;
    /** Fixed sider with mix-menu */
    mixSiderFixed: CommonType.YesOrNo;
    /** The refresh token */
    refreshToken: string;
    /** The theme color */
    themeColor: string;
    /** The dark mode */
    darkMode: boolean;
    /** 用户主动选择过明暗主题：Y 已选择；N 仅保存过其它外观设置；旧版无此键 */
    cubeThemeChosen: CommonType.YesOrNo;
    /** The theme settings */
    themeSettings: App.Theme.ThemeSetting;
    /**
     * The override theme flags
     *
     * The value is the build time of the project
     */
    overrideThemeFlag: string;
    /** The global tabs */
    globalTabs: App.Global.Tab[];
    /** The backup theme setting before is mobile */
    backupThemeSettingBeforeIsMobile: {
      layout: UnionKey.ThemeLayoutMode;
      siderCollapse: boolean;
    };

    /** The last login user id */
    lastLoginUserId: string;
    /** Curated Cube theme family, or "custom" after manually changing colors */
    cubeThemeFamily: string;
    /** Cube UI density: comfortable or compact */
    cubeDensity: string;
    /** Preferred entity form container: drawer or modal */
    formSurface: string;
    /** Recently opened menu paths, most recent first */
    menuSearchRecent: string[];
  }
}
