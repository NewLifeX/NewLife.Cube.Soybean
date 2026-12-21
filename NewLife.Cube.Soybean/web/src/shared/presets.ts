/**
 * 皮肤出厂页面呈现配置（preset）。
 *
 * 只做「不改字段语义」的轻量定制：列序、表单列数与分组；删除字段、改标签等
 * 破坏性配置请写在业务侧 `registerPagePreset` 调用中。未列出的实体沿用后端 `/meta`。
 */
import type { PagePreset } from '@newlifex/cube';
import { installPagePresets } from './renderers';

const SKIN_PRESETS: Record<string, PagePreset> = {
  // 审计日志：与后端 LogController 的字段顺序保持一致（类别→操作→成功→详细内容→追踪→用户名→IP→物理地址→时间）
  '/Admin/Log': {
    list: {
      order: ['Category', 'Action', 'Success', 'Remark', 'TraceId', 'UserName', 'CreateIP', 'CreateAddress', 'CreateTime']
    }
  },
  // 用户表单：两列分组，分类即页签（与设计稿一致）
  '/Admin/User': {
    form: {
      columns: 2,
      groupBy: 'category'
    }
  },
  // 角色表单：权限串字段较宽，单列排布避免横向压缩
  '/Admin/Role': {
    form: {
      columns: 2,
      groupBy: 'category'
    }
  },
  // 定时作业：把调度关键列前置，执行结果与日志列保持在末尾
  '/Cube/CronJob': {
    list: {
      order: ['Id', 'Name', 'Cron', 'Enable', 'NextTime', 'LastTime', 'LastResult']
    }
  }
};

/** 安装出厂预设（应用启动时调用一次） */
export function installSkinPresets(): void {
  installPagePresets(SKIN_PRESETS);
}
