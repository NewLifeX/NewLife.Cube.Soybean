import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

/** 构建时间（Asia/Shanghai），写入 index.html 的 buildTime meta */
export function getBuildTime() {
  dayjs.extend(utc);
  dayjs.extend(timezone);

  return dayjs.tz(Date.now(), 'Asia/Shanghai').format('YYYY-MM-DD HH:mm:ss');
}
