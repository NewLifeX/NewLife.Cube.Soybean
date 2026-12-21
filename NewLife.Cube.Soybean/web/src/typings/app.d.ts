/** The global namespace for the app */
declare namespace App {
  /** Theme namespace */
  namespace Theme {
    type ColorPaletteNumber = import('@sa/color').ColorPaletteNumber;

    /** Theme setting */
    interface ThemeSetting {
      /** Theme scheme */
      themeScheme: UnionKey.ThemeScheme;
      /** grayscale mode */
      grayscale: boolean;
      /** colour weakness mode */
      colourWeakness: boolean;
      /** Whether to recommend color */
      recommendColor: boolean;
      /** Theme color */
      themeColor: string;
      /** Other color */
      otherColor: OtherColor;
      /** Whether info color is followed by the primary color */
      isInfoFollowPrimary: boolean;
      /** Layout */
      layout: {
        /** Layout mode */
        mode: UnionKey.ThemeLayoutMode;
        /** Scroll mode */
        scrollMode: UnionKey.ThemeScrollMode;
        /**
         * Whether to reverse the horizontal mix
         *
         * if true, the vertical child level menus in left and horizontal first level menus in top
         */
        reverseHorizontalMix: boolean;
      };
      /** Page */
      page: {
        /** Whether to show the page transition */
        animate: boolean;
        /** Page animate mode */
        animateMode: UnionKey.ThemePageAnimateMode;
      };
      /** Header */
      header: {
        /** Header height */
        height: number;
        /** Header breadcrumb */
        breadcrumb: {
          /** Whether to show the breadcrumb */
          visible: boolean;
          /** Whether to show the breadcrumb icon */
          showIcon: boolean;
        };
        /** Multilingual */
        multilingual: {
          /** Whether to show the multilingual */
          visible: boolean;
        };
        /** Global search */
        globalSearch: {
          /** Whether to show the global search */
          visible: boolean;
        };
      };
      /** Tab */
      tab: {
        /** Whether to show the tab */
        visible: boolean;
        /**
         * Whether to cache the tab
         *
         * If cache, the tabs will get from the local storage when the page is refreshed
         */
        cache: boolean;
        /** Tab height */
        height: number;
        /** Tab mode */
        mode: UnionKey.ThemeTabMode;
      };
      /** Fixed header and tab */
      fixedHeaderAndTab: boolean;
      /** Sider */
      sider: {
        /** Inverted sider */
        inverted: boolean;
        /** Sider width */
        width: number;
        /** Collapsed sider width */
        collapsedWidth: number;
        /** Sider width when the layout is 'vertical-mix' or 'horizontal-mix' */
        mixWidth: number;
        /** Collapsed sider width when the layout is 'vertical-mix' or 'horizontal-mix' */
        mixCollapsedWidth: number;
        /** Child menu width when the layout is 'vertical-mix' or 'horizontal-mix' */
        mixChildMenuWidth: number;
      };
      /** Footer */
      footer: {
        /** Whether to show the footer */
        visible: boolean;
        /** Whether fixed the footer */
        fixed: boolean;
        /** Footer height */
        height: number;
        /** Whether float the footer to the right when the layout is 'horizontal-mix' */
        right: boolean;
      };
      /** Watermark */
      watermark: {
        /** Whether to show the watermark */
        visible: boolean;
        /** Watermark text */
        text: string;
        /** Whether to use user name as watermark text */
        enableUserName: boolean;
      };
      /** define some theme settings tokens, will transform to css variables */
      tokens: {
        light: ThemeSettingToken;
        dark?: {
          [K in keyof ThemeSettingToken]?: Partial<ThemeSettingToken[K]>;
        };
      };
    }

    interface OtherColor {
      info: string;
      success: string;
      warning: string;
      error: string;
    }

    interface ThemeColor extends OtherColor {
      primary: string;
    }

    type ThemeColorKey = keyof ThemeColor;

    type ThemePaletteColor = {
      [key in ThemeColorKey | `${ThemeColorKey}-${ColorPaletteNumber}`]: string;
    };

    type BaseToken = Record<string, Record<string, string>>;

    interface ThemeSettingTokenColor {
      /** the progress bar color, if not set, will use the primary color */
      nprogress?: string;
      container: string;
      layout: string;
      inverted: string;
      'base-text': string;
    }

    interface ThemeSettingTokenBoxShadow {
      header: string;
      sider: string;
      tab: string;
    }

    interface ThemeSettingToken {
      colors: ThemeSettingTokenColor;
      boxShadow: ThemeSettingTokenBoxShadow;
    }

    type ThemeTokenColor = ThemePaletteColor & ThemeSettingTokenColor;

    /** Theme token CSS variables */
    type ThemeTokenCSSVars = {
      colors: ThemeTokenColor & { [key: string]: string };
      boxShadow: ThemeSettingTokenBoxShadow & { [key: string]: string };
    };
  }

  /** Global namespace */
  namespace Global {
    type VNode = import('vue').VNode;
    type RouteLocationNormalizedLoaded = import('vue-router').RouteLocationNormalizedLoaded;
    type RouteKey = import('@elegant-router/types').RouteKey;
    type RouteMap = import('@elegant-router/types').RouteMap;
    type RoutePath = import('@elegant-router/types').RoutePath;
    type LastLevelRouteKey = import('@elegant-router/types').LastLevelRouteKey;

    /** The global header props */
    interface HeaderProps {
      /** Whether to show the logo */
      showLogo?: boolean;
      /** Whether to show the menu toggler */
      showMenuToggler?: boolean;
      /** Whether to show the menu */
      showMenu?: boolean;
    }

    /** The global menu */
    type Menu = {
      /**
       * The menu key
       *
       * Equal to the route key
       */
      key: string;
      /** The menu label */
      label: string;
      /** The menu i18n key */
      i18nKey?: I18n.I18nKey | null;
      /** The route key */
      routeKey: RouteKey;
      /** The route path */
      routePath: RoutePath;
      /** The menu icon */
      icon?: () => VNode;
      /** 图标名（iconify 名称，供侧栏渲染 data 属性做可访问性/自动化断言） */
      iconName?: string;
      /** The menu children */
      children?: Menu[];
      /** 外部链接（点击直接打开，不进入 SPA 路由） */
      href?: string;
      /** 是否新窗口打开 */
      newWindow?: boolean;
      /** 是否参与菜单搜索（后端 menu.searchable=false 时不可搜） */
      searchable?: boolean;
    };

    type Breadcrumb = Omit<Menu, 'children'> & {
      options?: Breadcrumb[];
    };

    /** Tab route */
    type TabRoute = Pick<RouteLocationNormalizedLoaded, 'name' | 'path' | 'meta'> &
      Partial<Pick<RouteLocationNormalizedLoaded, 'fullPath' | 'query' | 'matched'>>;

    /** The global tab */
    type Tab = {
      /** The tab id */
      id: string;
      /** The tab label */
      label: string;
      /**
       * The new tab label
       *
       * If set, the tab label will be replaced by this value
       */
      newLabel?: string;
      /**
       * The old tab label
       *
       * when reset the tab label, the tab label will be replaced by this value
       */
      oldLabel?: string;
      /** The tab route key */
      routeKey: LastLevelRouteKey;
      /** The tab route path */
      routePath: RouteMap[LastLevelRouteKey];
      /** The tab route full path */
      fullPath: string;
      /** The tab fixed index */
      fixedIndex?: number | null;
      /**
       * Tab icon
       *
       * Iconify icon
       */
      icon?: string;
      /**
       * Tab local icon
       *
       * Local icon
       */
      localIcon?: string;
      /** I18n key */
      i18nKey?: I18n.I18nKey | null;
    };

    /** Form rule */
    type FormRule = import('element-plus').FormItemRule;

    /** The global dropdown key */
    type DropdownKey = 'refreshCurrent' | 'closeCurrent' | 'closeOther' | 'closeLeft' | 'closeRight' | 'closeAll';
  }

  /**
   * I18n namespace
   *
   * Locales type
   */
  namespace I18n {
    type RouteKey = import('@elegant-router/types').RouteKey;

    type LangType = 'en-US' | 'zh-CN';

    type LangOption = {
      label: string;
      key: LangType;
    };

    type I18nRouteKey = Exclude<RouteKey, 'root' | 'not-found'> | 'profile' | 'security' | 'tenants';

    type FormMsg = {
      required: string;
      invalid: string;
    };

    type Schema = {
      system: {
        title: string;
        updateTitle: string;
        updateContent: string;
        updateConfirm: string;
        updateCancel: string;
      };
      common: {
        loadFailed: string;
        operationFailed: string;
        action: string;
        add: string;
        addSuccess: string;
        backToHome: string;
        batchDelete: string;
        cancel: string;
        close: string;
        check: string;
        expandColumn: string;
        columnSetting: string;
        config: string;
        confirm: string;
        delete: string;
        deleteSuccess: string;
        confirmDelete: string;
        edit: string;
        warning: string;
        error: string;
        index: string;
        keywordSearch: string;
        enabled: string;
        disabled: string;
        logout: string;
        logoutConfirm: string;
        lookForward: string;
        modify: string;
        modifySuccess: string;
        noData: string;
        operate: string;
        pleaseCheckValue: string;
        refresh: string;
        reset: string;
        search: string;
        switch: string;
        tip: string;
        trigger: string;
        update: string;
        updateSuccess: string;
        userCenter: string;
        view: string;
        yesOrNo: {
          yes: string;
          no: string;
        };
      };
      request: {
        logout: string;
        logoutMsg: string;
        logoutWithModal: string;
        logoutWithModalMsg: string;
        refreshToken: string;
        tokenExpired: string;
        forbidden: string;
        tooManyRequests: string;
      };
      theme: {
        themeSchema: { title: string } & Record<UnionKey.ThemeScheme, string>;
        grayscale: string;
        colourWeakness: string;
        layoutMode: { title: string; reverseHorizontalMix: string } & Record<UnionKey.ThemeLayoutMode, string>;
        recommendColor: string;
        recommendColorDesc: string;
        themeColor: {
          title: string;
          followPrimary: string;
        } & Record<Theme.ThemeColorKey, string>;
        scrollMode: { title: string } & Record<UnionKey.ThemeScrollMode, string>;
        page: {
          animate: string;
          mode: { title: string } & Record<UnionKey.ThemePageAnimateMode, string>;
        };
        fixedHeaderAndTab: string;
        header: {
          height: string;
          breadcrumb: {
            visible: string;
            showIcon: string;
          };
          multilingual: {
            visible: string;
          };
          globalSearch: {
            visible: string;
          };
        };
        tab: {
          visible: string;
          cache: string;
          height: string;
          mode: { title: string } & Record<UnionKey.ThemeTabMode, string>;
        };
        sider: {
          inverted: string;
          width: string;
          collapsedWidth: string;
          mixWidth: string;
          mixCollapsedWidth: string;
          mixChildMenuWidth: string;
        };
        footer: {
          visible: string;
          fixed: string;
          height: string;
          right: string;
        };
        watermark: {
          visible: string;
          text: string;
          enableUserName: string;
        };
        familyTitle: string;
        familyHint: string;
        family: {
          qinglan: string;
          qingchuan: string;
          songmo: string;
          mushan: string;
          xuansu: string;
          chapo: string;
        };
        densityTitle: string;
        densityHint: string;
        densityComfortable: string;
        densityCompact: string;
        formSurfaceTitle: string;
        formSurfaceHint: string;
        formSurfaceDrawer: string;
        formSurfaceModal: string;
        themeDrawerTitle: string;
        pageFunTitle: string;
        configOperation: {
          copyConfig: string;
          copySuccessMsg: string;
          resetConfig: string;
          resetSuccessMsg: string;
        };
      };
      route: Record<I18nRouteKey, string>;
      page: {
        list: {
          loadFailed: string;
          retry: string;
          advanced: string;
          import: string;
          importSuccess: string;
          readOnly: string;
          selected: string;
          confirmBatchDelete: string;
          enableSuccess: string;
          disableSuccess: string;
          chart: string;
          chartTitle: string;
          chartEmpty: string;
          chartFailed: string;
          chartMapLoading: string;
          mapSearchFailed: string;
          toolbarFailed: string;
          exportFailed: string;
          importFailed: string;
          treeUp: string;
          treeDown: string;
          treeSortUnsupported: string;
          detail: string;
          columnUp: string;
          columnDown: string;
          columnReset: string;
          developBackupConfirm: string;
          contract: string;
          deleteAll: string;
          deleteAllConfirm: string;
          deleteAllNeedQuery: string;
          batchBar: string;
          clearSelection: string;
          batchEnable: string;
          batchDisable: string;
          confirmBatchEnable: string;
          confirmBatchDisable: string;
          restore: string;
          restoreConfirm: string;
          restoreSuccess: string;
          importTitle: string;
          importRows: string;
          importFailedRows: string;
          importTotal: string;
          importSuccessRows: string;
          importInvalid: string;
          importRow: string;
          importSheet: string;
          importReason: string;
          importBatch: string;
          importErrorsTitle: string;
          importDownloadFailed: string;
          importNoErrors: string;
          importHint: string;
          importUnsupported: string;
          importNoRows: string;
          importFailureDetail: string;
          statTotal: string;
          statPageScope: string;
          develop: string;
          developBackup: string;
          developBackupExport: string;
          developRestore: string;
          developClear: string;
          developRestoreConfirm: string;
          developClearTitle: string;
          developClearConfirm: string;
          developClearSuccess: string;
          developFailed: string;
          developOnlyDev: string;
          columnFixed: string;
          columnFixedNone: string;
          columnFixedLeft: string;
          columnFixedRight: string;
          rendererMissing: string;
          noMetaTitle: string;
          noMetaDesc: string;
          noMetaEndpoints: string;
          metaLoadFailed: string;
        };
        form: {
          addTitle: string;
          editTitle: string;
          viewTitle: string;
          required: string;
          requiredHint: string;
          basicInfo: string;
          extensionInfo: string;
          permissionMenu: string;
          permissionGranted: string;
          permissionHint: string;
          permissionGrantAll: string;
          permissionGrantRead: string;
          permissionRevokeAll: string;
          permissionRestricted: string;
          permissionNone: string;
          permissionLoadFailed: string;
          rootMenu: string;
          upload: string;
          chooseFile: string;
          jsonInvalid: string;
          compactJson: string;
          color: string;
          clear: string;
          uploadSuccess: string;
          uploadFailed: string;
          uploadTooLarge: string;
          uploadTypeRejected: string;
          download: string;
          timeSpanHours: string;
          timeSpanMinutes: string;
          timeSpanSeconds: string;
          groupBasic: string;
          groupMore: string;
          defaultTip: string;
          unsavedConfirm: string;
          fieldErrors: string;
          description: string;
        };
        search: {
          keywordPlaceholder: string;
          numberPlaceholder: string;
          all: string;
          startTime: string;
          endTime: string;
          expand: string;
          collapse: string;
          query: string;
          reset: string;
          boolYes: string;
          boolNo: string;
          rangeStart: string;
          rangeEnd: string;
          fileExists: string;
          userPlaceholder: string;
        };
        auth: {
          passwordTab: string;
          codeTab: string;
          sms: string;
          mail: string;
          account: string;
          accountPlaceholder: string;
          mobilePlaceholder: string;
          mailPlaceholder: string;
          codePlaceholder: string;
          sendCode: string;
          resend: string;
          seconds: string;
          login: string;
          register: string;
          forgot: string;
          backLogin: string;
          registerTitle: string;
          registerSubtitle: string;
          passwordRegister: string;
          smsRegister: string;
          mailRegister: string;
          userName: string;
          userNamePlaceholder: string;
          email: string;
          emailPlaceholder: string;
          mobile: string;
          mobilePlaceholder: string;
          password: string;
          passwordPlaceholder: string;
          confirmPassword: string;
          confirmPasswordPlaceholder: string;
          captcha: string;
          captchaPlaceholder: string;
          refreshCaptcha: string;
          registerSuccess: string;
          registerPending: string;
          pendingActivationDesc: string;
          pendingActivationResend: string;
          pendingResendPrompt: string;
          pendingResendInvalid: string;
          pendingResendSent: string;
          forgotTitle: string;
          forgotSubtitle: string;
          channel: string;
          mailChannel: string;
          smsChannel: string;
          newPassword: string;
          confirmNewPassword: string;
          resetPassword: string;
          resetSuccess: string;
          sendSuccess: string;
          sendFailed: string;
          activateTitle: string;
          activateSubtitle: string;
          activateChannel: string;
          activate: string;
          activateSuccess: string;
          activateFailed: string;
          activateHint: string;
          activateDone: string;
          toLogin: string;
          securityTitle: string;
          securitySubtitle: string;
          contactVerify: string;
          mailVerified: string;
          mobileVerified: string;
          unverified: string;
          unbound: string;
          verify: string;
          change: string;
          newMail: string;
          newMobile: string;
          sendVerifyCode: string;
          verifySuccess: string;
          changePassword: string;
          oldPassword: string;
          oldPasswordPlaceholder: string;
          oldPasswordNotRequired: string;
          securityScore: string;
          securityScoreHint: string;
          forbiddenTenantHint: string;
          requiredPermission: string;
          switchTenant: string;
          newPasswordPlaceholder: string;
          confirmNewPasswordPlaceholder: string;
          passwordChanged: string;
          passwordRule: string;
          mfaTitle: string;
          mfaEnabled: string;
          mfaEnabledHint: string;
          mfaDisabled: string;
          mfaDisabledHint: string;
          mfaUnavailable: string;
          enableMfa: string;
          disableMfa: string;
          setupMfa: string;
          scanHint: string;
          secret: string;
          mfaCodePlaceholder: string;
          activateMfa: string;
          disableMfaHint: string;
          mfaEnabledDone: string;
          mfaDisabledDone: string;
          backupCodes: string;
          backupHint: string;
          savedBackup: string;
          closeAccount: string;
          closeAccountWarning: string;
          closeAccountDesc: string;
          closeAccountConfirm: string;
          closeAccountDone: string;
          closeAccountFailed: string;
          profileTitle: string;
          profileSubtitle: string;
          basicInfo: string;
          nickName: string;
          sex: string;
          birthday: string;
          avatar: string;
          save: string;
          saved: string;
          accountInfo: string;
          loginCount: string;
          lastLogin: string;
          registerTime: string;
          openProfile: string;
          openSecurity: string;
          exportData: string;
          exportDataSuccess: string;
          exportDataFailed: string;
          thirdParty: string;
          thirdPartyHint: string;
          bind: string;
          unbind: string;
          unbindConfirm: string;
          unboundOk: string;
          bindHint: string;
          bindEmpty: string;
          bindStatus: string;
          bindNone: string;
          onlineStatus: string;
          online: string;
          offline: string;
          accountRole: string;
          accountName: string;
          roleGroup: string;
          lastLoginIp: string;
        };
        shell: {
          menuSearchPlaceholder: string;
          menuSearchEmpty: string;
          notice: string;
          noticeEmpty: string;
          noticeReadAll: string;
          noticeMarkRead: string;
          viewAll: string;
          profile: string;
          security: string;
          workbench: string;
          role: string;
          online: string;
          offline: string;
          tenant: string;
          tenantSystem: string;
          tenantSwitchHint: string;
          tenantSwitched: string;
          tenantSwitchFailed: string;
          logout: string;
          logoutConfirm: string;
        };
        ai: {
          title: string;
          think: string;
          maximize: string;
          clear: string;
          empty: string;
          placeholder: string;
          analyze: string;
          fillForm: string;
          diagnose: string;
          tool: string;
          toolRunning: string;
          toolDone: string;
          toolFailed: string;
          browserTool: string;
          prefilled: string;
          fillUnavailable: string;
          interrupted: string;
          restore: string;
          close: string;
          failed: string;
          enableHint: string;
        };
        userNav: {
          ariaLabel: string;
          accountEyebrow: string;
          accountTitle: string;
          accountProfile: string;
          accountSecurity: string;
          accountTenants: string;
          adminContext: string;
          backToUsers: string;
          userFallback: string;
          detail: string;
          binds: string;
          tokens: string;
          oauth: string;
          logs: string;
          notices: string;
        };
        tenants: {
          title: string;
          subtitle: string;
          current: string;
          code: string;
          role: string;
          status: string;
          joinedAt: string;
          enabled: string;
          disabled: string;
          switch: string;
          switching: string;
          systemConsole: string;
          noTenants: string;
          empty: string;
          disabledField: string;
          disabledHint: string;
          loadFailed: string;
          switchConfirm: string;
          switchSuccess: string;
          switchFailed: string;
          backProfile: string;
        };
        userDetail: {
          title: string;
          basicInfo: string;
          back: string;
          profile: string;
          security: string;
          related: string;
          loadFailed: string;
          notFound: string;
          viewDetail: string;
          oauthBinds: string;
          tokens: string;
          sessions: string;
          logs: string;
          oauthLogs: string;
          notices: string;
          tenants: string;
        };
        workbench: {
          greeting: string;
          quickLinks: string;
          systemInfo: string;
          empty: string;
          monitorWaiting: string;
          cpu: string;
          memory: string;
          editLayout: string;
          finishLayout: string;
          saveLayout: string;
          resetLayout: string;
          dragHint: string;
          hiddenCards: string;
          noHiddenCards: string;
          hideCard: string;
          layoutSaved: string;
          layoutSaveFailed: string;
          layoutReset: string;
          logins: string;
          lastLogin: string;
          lastLoginIp: string;
          registerTime: string;
          diagnose: string;
          diagnoseTitle: string;
          diagnoseStart: string;
          diagnoseRunning: string;
          diagnoseEmpty: string;
          diagnoseFailed: string;
          diagnoseAdminOnly: string;
        };
        notify: {
          title: string;
          unread: string;
          category: string;
          keyword: string;
          readState: string;
          read: string;
          unreadOnly: string;
          readOnly: string;
          start: string;
          end: string;
          query: string;
          reset: string;
          markRead: string;
          markAllRead: string;
          handle: string;
          handlePlaceholder: string;
          handleSuccess: string;
          delete: string;
          deleteConfirm: string;
          detail: string;
          back: string;
          selectHint: string;
          noContent: string;
          empty: string;
          preferences: string;
          preferencesHint: string;
          preferenceSaved: string;
          channelInApp: string;
          channelMail: string;
          channelSms: string;
          channelAppPush: string;
          device: string;
          deviceHint: string;
          deviceToken: string;
          devicePlatform: string;
          registerDevice: string;
          unregisterDevice: string;
          deviceRegistered: string;
          deviceUnregistered: string;
          deviceTokenRequired: string;
          streamConnected: string;
          streamConnecting: string;
          streamFallback: string;
          shared: string;
          handled: string;
          categorySystem: string;
          categoryBusiness: string;
          categorySecurity: string;
          categoryTask: string;
          categoryMarketing: string;
          total: string;
          all: string;
        };
        fileManager: {
          title: string;
          disabled: string;
          disabledHint: string;
          path: string;
          up: string;
          name: string;
          size: string;
          lastWrite: string;
          kind: string;
          folder: string;
          file: string;
          upload: string;
          newFolder: string;
          newFolderHint: string;
          rename: string;
          renameHint: string;
          create: string;
          created: string;
          renamed: string;
          nameRequired: string;
          nameInvalid: string;
          download: string;
          compress: string;
          decompress: string;
          copy: string;
          paste: string;
          clearClipboard: string;
          move: string;
          delete: string;
          deleteConfirm: string;
          downloadStarted: string;
          uploadSuccess: string;
          uploadFailed: string;
          copySuccess: string;
          pasteSuccess: string;
          moveSuccess: string;
          deleteSuccess: string;
          compressSuccess: string;
          decompressSuccess: string;
          actionFailed: string;
          selectFirst: string;
          root: string;
          clipboard: string;
          empty: string;
          loadFailed: string;
        };
        notificationSend: {
          title: string;
          subtitle: string;
          send: string;
          titleField: string;
          content: string;
          category: string;
          level: string;
          scope: string;
          scopeEach: string;
          scopeAny: string;
          recipients: string;
          userIds: string;
          roleIds: string;
          departmentIds: string;
          all: string;
          toAdmins: string;
          template: string;
          templateCode: string;
          channels: string;
          channelDelays: string;
          link: string;
          bizId: string;
          cancelOnRead: string;
          expireTime: string;
          sendSuccess: string;
          sendFailed: string;
          records: string;
          templates: string;
          retry: string;
          retried: string;
          saveTemplate: string;
          deleteTemplate: string;
          templateDeleted: string;
          templateSaved: string;
          recordChannel: string;
          recordUser: string;
          recordRead: string;
          recordSuccess: string;
          recordTime: string;
          success: string;
          failed: string;
          noTemplates: string;
          requiredTitle: string;
          recipientsRequired: string;
          templateHint: string;
          newTemplate: string;
          templateCodeRequired: string;
        };
        cron: {
          title: string;
          nextTime: string;
          lastTime: string;
          executeNow: string;
          executeConfirm: string;
          executed: string;
          executeFailed: string;
          logs: string;
        };
        login: {
          welcome: string;
          welcomeSub: string;
          signingIn: string;
          tenantSwitchLabel: string;
          configLoadFailed: string;
          brand: string;
          brandSub: string;
          heroTitle: string;
          heroDesc: string;
          heroPoint1: string;
          heroPoint2: string;
          heroPoint3: string;
          heroPoint4: string;
          common: {
            loginOrRegister: string;
            userNamePlaceholder: string;
            phonePlaceholder: string;
            codePlaceholder: string;
            captchaPlaceholder: string;
            passwordPlaceholder: string;
            confirmPasswordPlaceholder: string;
            codeLogin: string;
            confirm: string;
            back: string;
            validateSuccess: string;
            loginSuccess: string;
            welcomeBack: string;
          };
          pwdLogin: {
            title: string;
            rememberMe: string;
            forgetPassword: string;
            register: string;
            otherAccountLogin: string;
            otherLoginMode: string;
            superAdmin: string;
            admin: string;
            user: string;
          };
          codeLogin: {
            title: string;
            getCode: string;
            reGetCode: string;
            sendCodeSuccess: string;
            imageCodePlaceholder: string;
          };
          register: {
            title: string;
            agreement: string;
            protocol: string;
            policy: string;
          };
          resetPwd: {
            title: string;
          };
          bindWeChat: {
            title: string;
          };
        };
        about: {
          title: string;
          introduction: string;
          projectInfo: {
            title: string;
            version: string;
            latestBuildTime: string;
            githubLink: string;
            previewLink: string;
          };
          prdDep: string;
          devDep: string;
        };
        home: {
          branchDesc: string;
          greeting: string;
          weatherDesc: string;
          projectCount: string;
          todo: string;
          message: string;
          downloadCount: string;
          registerCount: string;
          schedule: string;
          study: string;
          work: string;
          rest: string;
          entertainment: string;
          visitCount: string;
          turnover: string;
          dealCount: string;
          projectNews: {
            title: string;
            moreNews: string;
            desc1: string;
            desc2: string;
            desc3: string;
            desc4: string;
            desc5: string;
          };
          creativity: string;
        };
        function: {
          tab: {
            tabOperate: {
              title: string;
              addTab: string;
              addTabDesc: string;
              closeTab: string;
              closeCurrentTab: string;
              closeAboutTab: string;
              addMultiTab: string;
              addMultiTabDesc1: string;
              addMultiTabDesc2: string;
            };
            tabTitle: {
              title: string;
              changeTitle: string;
              change: string;
              resetTitle: string;
              reset: string;
            };
          };
          multiTab: {
            routeParam: string;
            backTab: string;
          };
          toggleAuth: {
            toggleAccount: string;
            authHook: string;
            superAdminVisible: string;
            adminVisible: string;
            adminOrUserVisible: string;
          };
          request: {
            repeatedErrorOccurOnce: string;
            repeatedError: string;
            repeatedErrorMsg1: string;
            repeatedErrorMsg2: string;
          };
        };
        alova: {
          scenes: {
            captchaSend: string;
            autoRequest: string;
            visibilityRequestTips: string;
            pollingRequestTips: string;
            networkRequestTips: string;
            refreshTime: string;
            startRequest: string;
            stopRequest: string;
            requestCrossComponent: string;
            triggerAllRequest: string;
          };
        };
        manage: {
          common: {
            status: {
              enable: string;
              disable: string;
            };
          };
          role: {
            title: string;
            roleName: string;
            roleCode: string;
            roleStatus: string;
            roleDesc: string;
            form: {
              roleName: string;
              roleCode: string;
              roleStatus: string;
              roleDesc: string;
            };
            addRole: string;
            editRole: string;
            menuAuth: string;
            buttonAuth: string;
          };
          user: {
            title: string;
            userName: string;
            userGender: string;
            nickName: string;
            userPhone: string;
            userEmail: string;
            userStatus: string;
            userRole: string;
            form: {
              userName: string;
              userGender: string;
              nickName: string;
              userPhone: string;
              userEmail: string;
              userStatus: string;
              userRole: string;
            };
            addUser: string;
            editUser: string;
            gender: {
              male: string;
              female: string;
            };
          };
          menu: {
            home: string;
            title: string;
            id: string;
            parentId: string;
            menuType: string;
            menuName: string;
            routeName: string;
            routePath: string;
            pathParam: string;
            layout: string;
            page: string;
            i18nKey: string;
            icon: string;
            localIcon: string;
            iconTypeTitle: string;
            order: string;
            constant: string;
            keepAlive: string;
            href: string;
            hideInMenu: string;
            activeMenu: string;
            multiTab: string;
            fixedIndexInTab: string;
            query: string;
            button: string;
            buttonCode: string;
            buttonDesc: string;
            menuStatus: string;
            form: {
              home: string;
              menuType: string;
              menuName: string;
              routeName: string;
              routePath: string;
              pathParam: string;
              layout: string;
              page: string;
              i18nKey: string;
              icon: string;
              localIcon: string;
              order: string;
              keepAlive: string;
              href: string;
              hideInMenu: string;
              activeMenu: string;
              multiTab: string;
              fixedInTab: string;
              fixedIndexInTab: string;
              queryKey: string;
              queryValue: string;
              button: string;
              buttonCode: string;
              buttonDesc: string;
              menuStatus: string;
            };
            addMenu: string;
            editMenu: string;
            addChildMenu: string;
            type: {
              directory: string;
              menu: string;
            };
            iconType: {
              iconify: string;
              local: string;
            };
          };
        };
      };
      settingsCenter: {
        title: string;
        subtitle: string;
        save: string;
        saveSuccess: string;
        saved: string;
        unsaved: string;
        restore: string;
        unavailable: string;
        entries: Record<'Core' | 'Sys' | 'Star' | 'XCode' | 'Cube' | 'Soybean' | 'SmsConfig' | 'MailConfig' | 'OAuthConfig' | 'AccessRule', string>;
      };
      dbAdmin: {
        title: string;
        subtitle: string;
        listTitle: string;
        name: string;
        type: string;
        version: string;
        driver: string;
        driverVersion: string;
        entities: string;
        tables: string;
        backups: string;
        viewTables: string;
        viewEntities: string;
        viewDiff: string;
        compact: string;
        backup: string;
        backupAndCompress: string;
        downloadSchema: string;
        tableStructureTitle: string;
        entityStructureTitle: string;
        diffTitle: string;
        diffEmpty: string;
        noEntityModel: string;
        extraColumns: string;
        columnName: string;
        displayName: string;
        dataType: string;
        length: string;
        precision: string;
        keyFlag: string;
        nullable: string;
        description: string;
        compactSuccess: string;
        compactFailed: string;
        compressConfirm: string;
        confirmAction: string;
        compressSuccess: string;
        compressFailed: string;
        backupSuccess: string;
        backupFailed: string;
        downloadFailed: string;
      };
      serverInfo: {
        title: string;
        subtitle: string;
        systemInfo: string;
        noSystemInfo: string;
        serverVars: string;
        serverHeaders: string;
        requestInfo: string;
        headerName: string;
        attrName: string;
        value: string;
        loadedModules: string;
        filterModules: string;
        fileName: string;
        productName: string;
        companyName: string;
        version: string;
        size: string;
        assemblies: string;
        filterAssemblies: string;
        assemblyName: string;
        assemblyTitle: string;
        fileVersion: string;
        assemblyVersion: string;
        compileTime: string;
        location: string;
        menuTree: string;
        selectModule: string;
        all: string;
        hidden: string;
        newWindow: string;
        noServerVars: string;
        noMenu: string;
        noData: string;
        labelSystem: string;
        labelPath: string;
        labelHost: string;
        labelLocal: string;
        labelRemote: string;
        labelApplication: string;
        labelApplicationTitle: string;
        labelVersion: string;
        labelOs: string;
        labelOsVersion: string;
        labelMachineId: string;
        labelMachineProduct: string;
        labelCpu: string;
        labelOpenTime: string;
        labelServerTime: string;
        labelMemory: string;
        labelProcessTime: string;
        labelGc: string;
      };
      widgetAdmin: {
        title: string;
        subtitle: string;
        groupOrder: string;
        group: string;
        widgetName: string;
        cols: string;
        sort: string;
        enable: string;
        itemOrder: string;
        moveUp: string;
        moveDown: string;
        adminOnly: string;
      };
      lovAdmin: {
        title: string;
        subtitle: string;
        add: string;
        addTitle: string;
        editTitle: string;
        keyword: string;
        keywordHint: string;
        type: string;
        all: string;
        typeEnum: string;
        typeList: string;
        typeEnumFull: string;
        typeListFull: string;
        code: string;
        codeRequired: string;
        codeTip: string;
        displayName: string;
        displayNameHint: string;
        valueField: string;
        valueFieldHint: string;
        labelField: string;
        labelFieldHint: string;
        source: string;
        sourceAuto: string;
        sourceManual: string;
        enabled: string;
        createTime: string;
        remark: string;
        enumValues: string;
        listConfig: string;
        lovType: string;
        deleteConfirm: string;
        confirmDelete: string;
        loadFailed: string;
        saveFailed: string;
        deleteFailed: string;
      };
      lovConfig: {
        title: string;
        enumItemsTab: string;
        autoManagedTip: string;
        valueColumn: string;
        labelColumn: string;
        addEnumItem: string;
        requestUrl: string;
        requestUrlTip: string;
        method: string;
        proxyRequest: string;
        proxyRequestTip: string;
        sameAppUrlTip: string;
        pageable: string;
        pageNumField: string;
        pageSizeField: string;
        dataPath: string;
        dataPathTip: string;
        totalPath: string;
        totalPathTip: string;
        fixedParams: string;
        searchFieldsTab: string;
        fieldName: string;
        displayTitle: string;
        controlType: string;
        refLov: string;
        addSearchField: string;
        editSearchField: string;
        fieldNameHint: string;
        titleHint: string;
        controlInput: string;
        controlSelect: string;
        controlLov: string;
        refLovHint: string;
        paramType: string;
        required: string;
        defaultValue: string;
        tableColumnsTab: string;
        columnTitle: string;
        columnWidth: string;
        columnAlign: string;
        addColumn: string;
        editColumn: string;
        fieldNameHintStatus: string;
        titleHintStatus: string;
        columnWidthPx: string;
        align: string;
        alignLeft: string;
        alignCenter: string;
        alignRight: string;
        sortable: string;
        refLovHintStatus: string;
        refLovTip: string;
        formatType: string;
        formatTypeHint: string;
        saveConfig: string;
        loadFailed: string;
        saveSuccess: string;
        saveFailed: string;
        sortLabel: string;
        enabledLabel: string;
      };
      form: {
        required: string;
        userName: FormMsg;
        phone: FormMsg;
        pwd: FormMsg;
        confirmPwd: FormMsg;
        code: FormMsg;
        email: FormMsg;
      };
      dropdown: Record<Global.DropdownKey, string>;
      icon: {
        themeConfig: string;
        themeSchema: string;
        lang: string;
        fullscreen: string;
        fullscreenExit: string;
        reload: string;
        collapse: string;
        expand: string;
        pin: string;
        unpin: string;
      };
      datatable: {
        itemCount: string;
      };
      mapSearch: {
        placeholder: string;
      };
      cron: {
        placeholder: string;
        expression: string;
        incomplete: string;
        joiner: string;
        anyWeek: string;
        everyUnit: string;
        anyUnit: string;
        everyStep: string;
        rangeUnit: string;
        listUnit: string;
        atUnit: string;
        seg: Record<'second' | 'minute' | 'hour' | 'day' | 'month' | 'week', string>;
        unit: Record<'second' | 'minute' | 'hour' | 'day' | 'month' | 'week', string>;
        weekSun: string;
        weekMon: string;
        weekTue: string;
        weekWed: string;
        weekThu: string;
        weekFri: string;
        weekSat: string;
        presetEveryMinute: string;
        presetEvery5Minutes: string;
        presetEveryHour: string;
        presetEveryDay9: string;
        presetWorkday9: string;
        presetMonday9: string;
        presetMonthly1: string;
      };
      tenantMember: {
        title: string;
        subtitle: string;
        noTenantTitle: string;
        noTenantDesc: string;
        backTenants: string;
        standardList: string;
        user: string;
        userName: string;
        userPlaceholder: string;
        roles: string;
        rolesPlaceholder: string;
        status: string;
        enable: string;
        disable: string;
        joined: string;
        add: string;
        addSuccess: string;
        needUser: string;
        remove: string;
        removeConfirm: string;
        removeSuccess: string;
        adminProtected: string;
        empty: string;
      };
    };

    type GetI18nKey<T extends Record<string, unknown>, K extends keyof T = keyof T> = K extends string
      ? T[K] extends Record<string, unknown>
        ? `${K}.${GetI18nKey<T[K]>}`
        : K
      : never;

    type I18nKey = GetI18nKey<Schema>;

    type TranslateOptions<Locales extends string> = import('vue-i18n').TranslateOptions<Locales>;

    interface $T {
      (key: I18nKey): string;
      (key: I18nKey, plural: number, options?: TranslateOptions<LangType>): string;
      (key: I18nKey, defaultMsg: string, options?: TranslateOptions<I18nKey>): string;
      (key: I18nKey, list: unknown[], options?: TranslateOptions<I18nKey>): string;
      (key: I18nKey, list: unknown[], plural: number): string;
      (key: I18nKey, list: unknown[], defaultMsg: string): string;
      (key: I18nKey, named: Record<string, unknown>, options?: TranslateOptions<LangType>): string;
      (key: I18nKey, named: Record<string, unknown>, plural: number): string;
      (key: I18nKey, named: Record<string, unknown>, defaultMsg: string): string;
    }
  }

  /** Service namespace */
  namespace Service {
    /** Other baseURL key */
    type OtherBaseURLKey = 'demo';

    interface ServiceConfigItem {
      /** The backend service base url */
      baseURL: string;
      /** The proxy pattern of the backend service base url */
      proxyPattern: string;
    }

    interface OtherServiceConfigItem extends ServiceConfigItem {
      key: OtherBaseURLKey;
    }

    /** The backend service config */
    interface ServiceConfig extends ServiceConfigItem {
      /** Other backend service config */
      other: OtherServiceConfigItem[];
    }

    interface SimpleServiceConfig extends Pick<ServiceConfigItem, 'baseURL'> {
      other: Record<OtherBaseURLKey, string>;
    }

    /** The backend service response data */
    type Response<T = unknown> = {
      /** The backend service response code */
      code: string;
      /** The backend service response message */
      msg: string;
      /** The backend service response data */
      data: T;
    };

    /** The demo backend service response data */
    type DemoResponse<T = unknown> = {
      /** The backend service response code */
      status: string;
      /** The backend service response message */
      message: string;
      /** The backend service response data */
      result: T;
    };
  }
}
