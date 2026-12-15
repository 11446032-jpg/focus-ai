import Link from 'next/link';
import { mmss } from '@/lib/youtube';
import { jumpHref, thumb } from '@/lib/studentData';

// 影片庫的縮圖卡片：點了回到課程頁並播放這支影片
export default function VideoCard({ v, asked }) {
  return (
    <Link href={jumpHref(v.course_id, v.id)} className="vcard">
      <div className="thumb">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={thumb(v.youtube_id)} alt="" loading="lazy" />
        {v.duration_sec ? <span className="dur">{mmss(v.duration_sec)}</span> : null}
        <span className="play" aria-hidden="true">▶</span>
      </div>
      <div className="vbody">
        <h3>{v.title || '未命名影片'}</h3>
        <p>{v.course?.title}{asked ? ` · 問過 ${asked} 次` : ''}</p>
      </div>
    </Link>
  );
}
