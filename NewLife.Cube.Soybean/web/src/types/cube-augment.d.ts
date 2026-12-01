import '@newlifex/cube';

declare module '@newlifex/cube' {
  interface PageSetting {
    /** 树形实体：列表数据按父字段组装为父子层级，以树形表格渲染 */
    tree?: boolean;
  }

  interface WorkbenchWidgetView {
    /** 卡片分组名（后端工作台部件可选下发） */
    category?: string;
  }
}
