import { redirect } from 'next/navigation';

// 首頁直接就是登入頁（登入後會自動帶到老師或學生的頁面）
export default function Home() {
  redirect('/login');
}
