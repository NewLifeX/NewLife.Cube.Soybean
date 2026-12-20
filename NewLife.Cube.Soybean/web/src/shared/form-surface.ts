import { ref } from 'vue';
import { localStg } from '@/utils/storage';

/**
 * 表单打开方式（用户本机偏好）。
 *
 * - modal：居中弹窗（Soybean 现有默认，保持既有操作习惯）；
 * - drawer：右侧抽屉，保留列表上下文，可在主题抽屉切换。
 * 两者共用同一个表单主体、校验、草稿与关闭确认，仅外层容器不同。
 */
export type FormSurface = 'drawer' | 'modal';

export const FORM_SURFACE_KEY = 'formSurface';

function readFormSurface(): FormSurface {
  try {
    return localStg.get('formSurface') === 'drawer' ? 'drawer' : 'modal';
  } catch {
    return 'modal';
  }
}

const formSurface = ref<FormSurface>(readFormSurface());

/** 表单打开方式组合式函数 */
export function useFormSurface() {
  function setFormSurface(value: FormSurface) {
    formSurface.value = value === 'drawer' ? 'drawer' : 'modal';
    try {
      localStg.set('formSurface', formSurface.value);
    } catch {
      // 存储不可用时只在本次会话生效
    }
  }

  return { formSurface, setFormSurface };
}
