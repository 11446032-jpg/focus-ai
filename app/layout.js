import './globals.css';
import Header from '@/components/Header';

export const metadata = {
  title: 'FocusFlow AI',
  description: '對課程影片提問，AI 根據老師講過的片段回答，並附上可以跳轉的時間點。',
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-Hant">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700&family=Space+Grotesk:wght@500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <Header />
        <main className="wrap page">{children}</main>
      </body>
    </html>
  );
}
