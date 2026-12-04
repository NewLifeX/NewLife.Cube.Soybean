/** Element Plus 2.14 起表格组件改为泛型组件，类型声明里不再暴露静态 props，运行时仍是同一个 props 对象 */
const tableColumnProps = (ElTable.TableColumn as unknown as { props: Record<string, unknown> }).props;

/** global table column align */
tableColumnProps.align = {
  type: String,
  default: 'center'
};

/** global ElCard shadow */
ElCard.props.shadow = {
  type: String,
  default: 'never'
};

/** global ElForm require asterisk position */
ElForm.props.requireAsteriskPosition = {
  type: String,
  default: 'right'
};
