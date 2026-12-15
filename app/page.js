import Link from 'next/link';

export default function Home() {
  return (
    <>
      <section className="login">
        <div>
          <h1>對課程影片提問，直接跳到老師講的那一段</h1>
          <p>
            學生用一句話發問，系統從這門課的影片逐字稿找出最相關的片段，交給 AI 根據片段回答，並附上可以點的時間點。
            影片裡沒講過的，就不回答。
          </p>
          <div className="row-actions" style={{ marginTop: 20 }}>
            <Link href="/login" className="btnlink pri">登入</Link>
            <Link href="/login?mode=signup" className="btnlink">學生註冊</Link>
          </div>
        </div>
        <div className="hero" aria-hidden="true">
          <div className="player" style={{ marginBottom: 12 }}>
            <div className="screen" style={{ aspectRatio: '16/8' }}>
              <div className="t">第 3 週：正規化</div>
              <div className="now num">07:15 / 18:40</div>
              <div className="jumped num">已跳到 07:15</div>
            </div>
            <div className="track"><div className="rail"></div><div className="fill" style={{ width: '39%' }}></div><div className="pin" style={{ left: '25%' }}></div><div className="pin" style={{ left: '39%' }}></div></div>
            <div style={{ height: 12 }}></div>
          </div>
          <div className="me" style={{ marginLeft: 'auto', width: 'fit-content', marginBottom: 8 }}>2NF 跟 3NF 差在哪？</div>
          <div className="ai"><p>2NF 消除部分相依［1］，3NF 消除遞移相依［2］。</p></div>
        </div>
      </section>
      <section className="features">
        <div className="card"><h3>AI 影片問答</h3><p>只根據老師的影片回答，每個回答都附來源片段。</p></div>
        <div className="card"><h3>點時間點就跳轉</h3><p>不用再拖時間軸找，直接回到老師講解的地方。</p></div>
        <div className="card"><h3>模擬題練習</h3><p>問完可以馬上做幾題，或保留到看完整支影片再練習。</p></div>
      </section>
    </>
  );
}
