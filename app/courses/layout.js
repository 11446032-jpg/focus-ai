import './student.css';
import StudentNav from '@/components/StudentNav';

// 學生端共用版面：左邊選單＋右邊內容
export default function StudentLayout({ children }) {
  return (
    <div className="shell">
      <StudentNav />
      <div className="shell-main">{children}</div>
    </div>
  );
}
