import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: '隱私政策 - 雜事房',
  description: '了解雜事房如何蒐集、使用、保存與保護你的個人資料。',
};

const contactEmail = 'steph4mat@gmail.com';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="border-t border-ink/20 py-6 first:border-t-0 first:pt-0">
    <h2 className="mb-3 text-lg font-black text-ink">{title}</h2>
    <div className="space-y-3 text-sm leading-7 text-muted">{children}</div>
  </section>
);

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-paper px-5 py-10 text-ink sm:px-8 sm:py-12">
      <article className="mx-auto max-w-3xl">
        <Link href="/" className="inline-flex text-sm font-bold text-green underline underline-offset-4">
          &larr; 返回首頁
        </Link>

        <header className="py-8 sm:py-10">
          <p className="mb-2 text-sm font-bold text-green">雜事房</p>
          <h1 className="text-3xl font-black sm:text-4xl">隱私政策</h1>
          <p className="mt-3 text-sm text-muted">生效日期：2026 年 12 月 16 日</p>
        </header>

        <div className="mb-8 border border-green bg-mint/40 p-5 sm:p-6">
          <h2 className="text-base font-black">先說重點</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-7 text-muted">
            <li>雜事房目前僅提供年滿 18 歲的使用者使用。</li>
            <li>雜事房不會錄製、保存或轉錄你的視訊與音訊。</li>
            <li>我們不販售個人資料，也不將資料分享給第三方做跨網站行為廣告。</li>
            <li>待辦、備註與完成狀態只有你看得到；暱稱、即時影音與房間聊天會讓同房使用者看到。</li>
            <li>你可來信要求查詢、更正、停止使用或刪除個人資料與帳號。</li>
          </ul>
        </div>

        <Section title="1. 適用範圍與資料蒐集者">
          <p>
            本政策適用於雜事房網站、待辦清單、場次預約與線上共做服務。個人資料蒐集者為雜事房（以下稱「我們」）。
          </p>
          <p>
            隱私相關問題或權利請求，請寄至{' '}
            <a className="font-bold text-green underline" href={`mailto:${contactEmail}`}>
              {contactEmail}
            </a>
            。
          </p>
        </Section>

        <Section title="2. 我們蒐集哪些資料">
          <ul className="list-disc space-y-3 pl-5">
            <li><strong className="text-ink">帳號資料：</strong>電子郵件、暱稱、使用者識別碼、登入與帳號狀態。密碼由 Supabase 驗證系統處理，我們不保存可讀取的明文密碼。</li>
            <li><strong className="text-ink">你建立的內容：</strong>待辦、備註、重複設定、時區、預約、場次回顧與你傳送的房間聊天訊息。</li>
            <li><strong className="text-ink">場次與參與紀錄：</strong>預約、加入及離開時間、實際參與秒數、房間識別碼與開房資格紀錄。</li>
            <li><strong className="text-ink">影音與裝置權限：</strong>進入房間時，瀏覽器會依你的選擇使用攝影機與麥克風，傳輸即時影音。</li>
            <li><strong className="text-ink">技術資料：</strong>IP 位址、瀏覽器與裝置類型、請求時間、錯誤與安全紀錄。這些資料可能由代管服務商自動產生。</li>
            <li><strong className="text-ink">聯絡紀錄：</strong>你向我們提出問題、回報或權利請求時提供的內容。</li>
          </ul>
          <p>請不要在待辦、聊天或備註中填寫身分證號、金融帳號、醫療資料等非使用服務所需的敏感資訊。</p>
        </Section>

        <Section title="3. 蒐集與使用目的">
          <p>我們僅在提供與維護服務所需的範圍內使用資料，包括：</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>建立帳號、驗證身分及保存個人設定。</li>
            <li>提供待辦、預約、即時影音、聊天、參與時數與開房資格功能。</li>
            <li>維護服務安全、防止濫用、排除錯誤及處理客服請求。</li>
            <li>以彙整或去識別方式了解功能使用情況並改善產品。</li>
            <li>履行法令義務，或保護使用者與服務的權利及安全。</li>
          </ul>
          <p>目前沒有使用第三方廣告追蹤器或跨網站行為廣告。若未來加入分析或廣告工具，我們會先更新本政策，並在法律要求時取得你的同意。</p>
        </Section>

        <Section title="4. 其他人會看到什麼">
          <ul className="list-disc space-y-3 pl-5">
            <li>同房使用者會看到你的暱稱，以及你選擇開啟的即時視訊和音訊。</li>
            <li>你在房間傳送的聊天訊息會讓該房間的參與者看到，直到場次結束。</li>
            <li>你的待辦、備註、完成狀態與場次回顧預設只有你看得到。</li>
            <li>公開場次頁可能顯示場次名稱、時間、類型、人數與房主暱稱，但不會顯示你的待辦內容。</li>
          </ul>
        </Section>

        <Section title="5. 視訊、音訊與聊天">
          <p>
            即時影音由 LiveKit 傳輸。雜事房目前沒有啟用錄影、錄音或逐字稿功能，也不會用你的影音訓練 AI。LiveKit 說明，在未啟用錄製功能時，即時影音會在記憶體中處理而不會保存。
          </p>
          <p>房間聊天訊息會暫存在 Supabase，並在場次結束後由系統排程刪除；實際刪除可能有短暫處理時間。</p>
          <p>其他參與者仍可能使用自己的裝置截圖或錄影，這類行為不由雜事房控制。若你不方便露臉，可以關閉攝影機參與。</p>
        </Section>

        <Section title="6. Cookie 與瀏覽器儲存空間">
          <p>
            我們使用登入所需的 Cookie，以及瀏覽器的 localStorage 或 sessionStorage，保存待辦備份、提醒狀態、攝影機偏好、場次選擇和一次性提示等功能資料。這些工具用於提供服務，不用於第三方廣告。
          </p>
          <p>你可以從瀏覽器清除這些資料，但可能會被登出、失去尚未同步的本機資料，或需要重新設定偏好。</p>
        </Section>

        <Section title="7. 服務供應商與資料揭露">
          <p>我們使用下列服務供應商處理提供服務所需的資料：</p>
          <ul className="list-disc space-y-2 pl-5">
            <li><a className="font-bold text-green underline" href="https://supabase.com/privacy" target="_blank" rel="noreferrer">Supabase</a>：帳號驗證、資料庫與即時資料功能。</li>
            <li><a className="font-bold text-green underline" href="https://trust.livekit.io/faq" target="_blank" rel="noreferrer">LiveKit</a>：即時視訊與音訊傳輸。</li>
            <li><a className="font-bold text-green underline" href="https://vercel.com/legal/privacy-notice" target="_blank" rel="noreferrer">Vercel</a>：網站代管、傳輸與技術紀錄。</li>
          </ul>
          <p>我們也可能在你同意、法律要求、保護人身或服務安全，或企業合併與資產移轉時揭露必要資料；如發生移轉，受讓方仍須依本政策或同等保護標準處理資料。</p>
        </Section>

        <Section title="8. 保存期間、地區、對象與方式">
          <ul className="list-disc space-y-3 pl-5">
            <li><strong className="text-ink">期間：</strong>帳號、待辦、預約、完成與參與紀錄原則上保存至帳號刪除或不再需要達成上述目的為止；依法令、安全調查或備份週期需要時可能延長。</li>
            <li><strong className="text-ink">地區：</strong>資料可能在台灣、美國及服務供應商設有基礎設施的地區處理。</li>
            <li><strong className="text-ink">對象：</strong>雜事房、經授權的協作者、上述服務供應商、依法有權機關，以及第 4 節所述同房使用者。</li>
            <li><strong className="text-ink">方式：</strong>以自動或非自動的數位方式蒐集、儲存、查詢、傳輸、使用與刪除。</li>
          </ul>
          <p>跨境處理時，我們會採取合理的契約、權限及安全措施，要求供應商提供適當保護。</p>
        </Section>

        <Section title="9. 你的權利與選擇">
          <p>你可依法要求查詢或閱覽、取得複本、補充或更正、停止蒐集或使用，以及刪除你的個人資料。請使用註冊信箱寄信至聯絡信箱；為保護帳號，我們可能先確認你的身分。</p>
          <p>你也可以隨時關閉攝影機或麥克風。電子郵件與必要驗證資料是建立帳號所需；若不提供，將無法使用登入功能。暱稱、待辦與影音權限則可由你選擇，但未提供時對應功能可能無法使用。</p>
          <p>刪除請求可能受法定保存義務、詐欺防制、安全調查或權利主張等例外限制；若無法完全執行，我們會說明原因。</p>
        </Section>

        <Section title="10. 美國與加州使用者補充說明">
          <p>我們不販售個人資料，也不為跨情境行為廣告而分享個人資料，因此目前沒有需要透過「選擇退出販售或分享」處理的活動。</p>
          <p>我們不使用第三方跨網站廣告追蹤。由於業界對 Do Not Track 尚無統一標準，DNT 訊號不會改變登入、安全等必要處理；Global Privacy Control 訊號也不會改變目前做法，因為我們沒有販售或分享個人資料。</p>
          <p>若《加州消費者隱私法》及其修法適用，你可能享有知悉、存取、更正、刪除、限制特定敏感資料使用、選擇退出販售或分享，以及不受差別待遇的權利，也可依法委託授權代理人提出請求。</p>
        </Section>

        <Section title="11. 兒童與未成年人">
          <p>雜事房目前僅提供年滿 18 歲的使用者使用。我們不會在明知的情況下蒐集未滿 18 歲者的個人資料。</p>
          <p>若我們發現未滿 18 歲者建立或使用帳號，可能停用該帳號並刪除相關個人資料。若你認為未成年人已向我們提供資料，請聯絡我們處理。</p>
        </Section>

        <Section title="12. 資料安全">
          <p>我們採取合理的技術與管理措施，包括傳輸加密、身分驗證、資料庫列級權限與最小權限控管。但任何網路服務都無法保證絕對安全；若發生依法需要通知的資料事件，我們會依適用法令通知受影響使用者與主管機關。</p>
        </Section>

        <Section title="13. 政策更新與聯絡方式">
          <p>若服務或法律要求改變，我們可能更新本政策並調整頁首生效日期。重大變更會以網站內明顯通知告知，並在法律要求時重新取得同意。</p>
          <p>
            如有問題或要行使權利，請寄信至{' '}
            <a className="font-bold text-green underline" href={`mailto:${contactEmail}`}>{contactEmail}</a>
            ，或前往 <Link href="/contact" className="font-bold text-green underline">聯絡我們</Link>。
          </p>
        </Section>
      </article>
    </main>
  );
}
