// ============================================================
// 更新內容：只顯示在設定頁的「最新更新項目」（2026-12-13 起不再跳出通知）。
//
// 有使用者看得到的改動就在最上面加一筆，version 填這次 version.js 的 APP_VERSION。
// 只是小修、不用特別說的版本不必加。
// 三種語言都要寫；某種語言漏寫會改用中文。
// ============================================================
window.SB_RELEASE_NOTES = [
  {
    version: "1078",
    date: "2027-01-02",
    "zh-Hant": ["群組首頁最上面多了「公告」：集合時間、注意事項貼一次，大家打開就看得到，也會收到通知", "看到了就按「收到」，貼的人看得到誰收到了。公告可以置頂，也可以設定顯示到哪一天", "改投票截止日時，日曆被視窗蓋住點不到，修好了"],
    ja: ["グループのホームのいちばん上に「お知らせ」ができました。集合時間や注意事項を一度書けば、みんなに表示され、通知も届きます", "読んだら「確認しました」を押すと、書いた人に誰が確認したかが伝わります。固定したり、表示する期限を決めたりできます", "投票の締め切りを変えるとき、カレンダーがウィンドウの後ろに隠れて押せなかったのを直しました"],
    en: ["Notices: post when and where to meet once, and it sits at the top of the group home for everyone, with a notification", "Press “Got it” when you have read one, and the person who posted it can see who has. Notices can be pinned or shown until a date you choose", "Fixed: when changing a poll’s deadline, the calendar was hidden behind the window"]
  },
  {
    version: "1077",
    date: "2026-12-30",
    "zh-Hant": ["自動選類別認得更多：多了三千個左右的菜名、日用品、連鎖店、品牌和景點，簡體字和日文漢字也認得", "沒見過的店名，會照你們群組平常最常分的那一類選。選錯改一次就記住", "名稱看不出來時，也會看個人品項和備註寫了什麼"],
    ja: ["カテゴリの自動選択がもっとわかるように。料理、日用品、チェーン店、ブランド、観光地など約3,000語を追加しました。日本の漢字や簡体字の書き方にも対応します", "初めてのお店は、グループでいちばん多く使っているカテゴリを選びます。一度直せば覚えます", "名前だけでわからないときは、個人の品目やメモも見て選びます"],
    en: ["Categories: about 3,000 more dishes, household items, chains, brands and sights are recognized, also when written in simplified Chinese or Japanese characters", "A shop nobody has recorded before gets the category your group uses most for such names. Correct it once and it is remembered", "When the name says nothing, the personal items and the note are looked at too"]
  },
  {
    version: "1076",
    date: "2026-12-30",
    "zh-Hant": ["類別更自動：以前記過的店會照上次的分類，不用再選一次", "拍收據時店名看不出來，就看品項決定類別", "固定支出打名稱也會自動選類別", "名稱可以只打表情符號，例如 🍜、🎬"],
    ja: ["カテゴリがもっと自動に。前に記録したお店は、前回と同じカテゴリになります", "レシートは、店名でわからないときは品目を見てカテゴリを選びます", "固定費も名前を入れるとカテゴリが自動で選ばれます", "🍜 や 🎬 のような絵文字だけの名前でもわかります"],
    en: ["Categories pick themselves more often: a shop you recorded before gets the same category as last time", "Receipts: when the shop name says nothing, the items decide the category", "Fixed costs get a category from their name too", "Emoji names such as 🍜 or 🎬 work as well"]
  },
  {
    version: "1075",
    date: "2026-12-30",
    "zh-Hant": ["記一筆時自動選的類別準很多：水費、蝦皮、Uber Eats 這些不會再選錯", "多一個類別「居家帳單」，放水電、房租和訂閱。以前記的不會變動", "同一個人連著記的幾筆，通知合成一則，點開看每一筆", "月初還沒有人記帳時，首頁先顯示上個月", "日期都用同一種寫法，紀錄頁只在換年的地方寫一次年份", "記超過 1,000 筆的群組，每一筆都會算進去"],
    ja: ["記録するときに自動で選ばれるカテゴリがぐっと正確になりました", "カテゴリ「家賃・光熱費」が増えました。家賃、電気や水道、サブスク用です。これまでの記録は変わりません", "同じ人が続けて記録したものは、通知が1件にまとまります。開くと1件ずつ見られます", "月の初めでまだ記録がないときは、ホームに先月を表示します", "日付の書き方をそろえました。記録ページでは年が変わるところに一度だけ年が出ます", "記録が1,000件を超えるグループでも、すべての記録を計算に入れます"],
    en: ["The category picked for you when you add an expense is right far more often", "New category, Home Bills, for utilities, rent and subscriptions. Older records stay as they are", "When one person adds several expenses in a row you get one notification. Open it to see each one", "At the start of a month with nothing recorded yet, the home page shows last month", "Dates are written one way everywhere, and the records page shows the year once, where it changes", "Groups with more than 1,000 records now have every one of them counted"]
  },
  {
    version: "1073",
    date: "2026-12-30",
    "zh-Hant": ["記一筆：誰要分直接點頭像，常一起分的人一鍵選好", "個人自付的品項在支出明細看得到名稱了（這版之後記的才有）", "日期差太多會先問一次，收據讀到的日期也會", "固定支出每天凌晨自動記，不用有人打開 App；首頁改成只算你要負擔的部分", "紀錄：不是今年的日期會寫出年份，還款列變短；篩選的「誰」合成一個", "互相抵銷只通知一次；電腦版首頁左邊補上固定支出和群組留言", "修正：還款沒寫備註卻顯示「支出項目」、美金這類有小數的幣別平分後加起來不對"],
    ja: ["記録するとき、割り勘する人をアイコンで選べます。よく一緒に割り勘する組み合わせはワンタップです", "個人の項目の名前が支出の詳細に出ます（このバージョン以降に記録したもの）", "日付が離れすぎていると、保存前に一度確認します。レシートから読み取った日付も同じです", "固定費は毎日自動で記録されます。だれもアプリを開かなくても大丈夫です。ホームには自分の負担分だけを表示します", "記録：今年以外の日付には年を表示し、返済の行を短くしました。フィルターの「メンバー」は1つにまとめました", "相殺の通知は1回だけになりました。パソコンのホームは左側に固定費とメッセージが並びます", "修正：メモのない返済に「支出項目」と出ていた問題、米ドルなど小数のある通貨の均等割りで合計が合わない問題"],
    en: ["Adding an expense: tap the faces to choose who shares it. People who often share are one tap", "Own items show their names in the expense details, for anything added from this version on", "A date that looks far off is asked about once before saving, including dates read from receipts", "Fixed costs are recorded every night even if nobody opens the app. The home page counts only your share", "Records: dates from other years show the year, repayment rows are shorter, and the filters now have a single Who", "Offsetting sends one notification instead of two. On a computer, fixed costs and messages fill the left side of the home page", "Fixed: repayments without a note showed a made-up title, and equal splits in currencies with cents did not add up"]
  },
  {
    version: "1072",
    date: "2026-12-29",
    "zh-Hant": ["支出和還款有修改紀錄了：打開明細看得到誰在什麼時候改了什麼，改之前和改之後都寫出來", "紀錄頁右上角的「修改紀錄」列出整個群組改過和刪掉的帳，刪掉的可以復原，留言也會一起回來", "別人改了你記的帳，記帳者還是你，不會換人", "修正：刪除別人記的帳之後按「復原」，會救不回來"],
    ja: ["支出と返済に編集履歴がつきました。詳細を開くと、誰がいつ何を変えたか、変更前と変更後がわかります", "記録ページ右上の「編集履歴」に、グループで編集・削除した記録が並びます。削除したものはコメントごと元に戻せます", "ほかの人が編集しても、記録者は最初に記録した人のままです", "修正：ほかの人が記録したものを削除したあと、「元に戻す」が失敗していました"],
    en: ["Expenses and repayments now keep an edit history: open one to see who changed what and when, before and after", "Edit history, at the top right of the records page, lists everything your group edited or deleted. Deleted items can be restored, comments included", "When someone edits an item you added, it still says you added it", "Fixed: Undo failed after deleting an item that someone else had added"]
  },
  {
    version: "1069",
    date: "2026-12-20",
    "zh-Hant": ["節日裝飾從前兩天就開始，到後一天才收起來；新年和春節的日子不變", "標題下面的倒數只留跨年，其他節日直接是問候"],
    ja: ["季節の飾りは2日前から始まり、翌日まで続きます。お正月と旧正月の期間は変わりません", "タイトルの下のカウントダウンは年越しだけになり、ほかの日はあいさつが出ます"],
    en: ["Holiday decorations now start two days early and stay up one day after. New Year and Lunar New Year keep their own dates", "Only New Year counts down under the title. Other holidays simply show their greeting"]
  },
  {
    version: "1063",
    date: "2026-12-19",
    "zh-Hant": ["跨年換新裝：標題下面的標籤會倒數到午夜，然後換成新的年份；點年份可以再看一次換年"],
    ja: ["年越しの飾りが新しくなりました。タイトルの下で0時までカウントダウンし、新しい年に変わります。年をタップするともう一度見られます", "下の絵は台北101です。最後の8秒で明かりが一段ずつ灯り、0時に花火が上がって年が変わります"],
    en: ["New look for New Year: the label under the title counts down to midnight, then becomes the new year. Tap the year to see it turn again", "The picture below is Taipei 101: it lights up floor by floor in the last eight seconds, then sets off fireworks as the old year flies away and the new one pops in"]
  },
  {
    version: "1062",
    date: "2026-12-19",
    "zh-Hant": ["修正：再次打開分帳首頁時，「全組每個人的淨額」會一直停在載入中"],
    ja: ["修正：割り勘ホームを開き直すと、「グループ全員の収支」が読み込み中のままになっていました"],
    en: ["Fixed: Everyone's net kept loading when you opened the Splitbill home again"]
  },
  {
    version: "1061",
    date: "2026-12-19",
    "zh-Hant": ["幣別頁的「債務趨勢」從第一筆畫到今天，點線上任何一天就看得到那天的金額", "旅行這種只有幾天的帳，「花錢習慣」改成每天花多少", "「星期幾花的」和「什麼時候花錢」合成一張圖；「最常一起分帳」改成排行", "分帳首頁：拿掉「帳務狀態」，「全組每個人的淨額」直接攤開，寫出名字，可以切幣別，也能打開那個幣別的頁面", "「錢花去哪」點一類就列出那幾筆；拿掉不準的月底預估，還有跟別處重複的「誰先墊錢」", "圖表重新排過順序：先看欠款，再看花費；電腦上「本月」移到右邊"],
    ja: ["通貨ページの「負債の推移」は最初の記録から今日まで表示します。線の上をタップすると、その日の金額が出ます", "旅行のような数日だけの記録では、「使い方の傾向」に日ごとの支出を表示します", "曜日と時間帯のグラフを1つにまとめ、「よく一緒に割り勘する組み合わせ」はランキングにしました", "割り勘ホーム：「グループ全員の収支」だけにまとめ、名前を出しました。通貨を切り替えたり、その通貨のページを開いたりできます", "「使い道」は項目をタップすると内訳の記録が出ます。当たりにくい月末の予測と、ほかと重複していた「立て替えた人」のグラフをなくしました", "グラフの順番を見直しました。貸し借りが先、支出があとです。パソコンでは今月の支出が右側に移りました"],
    en: ["Debt Trend on currency pages now runs from your first bill to today. Tap any point on the line to see that day's amount", "For a few days of bills, such as a trip, Spending habits shows what you spent each day", "The weekday and time-of-day charts are now one, and who splits together most is a ranking", "Splitbill home: the separate status card is gone. Everyone's net now shows names, lets you switch currency, and opens that currency's page", "Tap a category under Where it went to list its bills. Removed the month-end estimate, which was often wrong, and the chart of who paid first, which repeated other numbers", "Charts are in a new order: what's owed first, then spending. On a computer, this month is on the right"]
  },
  {
    version: "1060",
    date: "2026-12-18",
    "zh-Hant": ["沒有網路也能看帳：會先顯示上次的內容，並寫明是什麼時候的，網路回來自動更新", "分帳首頁和幣別頁打開就有數字，不用等", "網路不穩時不會再誤說你沒有群組，也不會被帶到登入頁", "「記一筆」填到一半離開，下次打開會接著填", "派派說話時不會再擋住金額", "出錯時改用看得懂的說明；幾個小按鈕變得好按"],
    ja: ["接続がなくても帳簿を見られます。前回の内容をその時刻つきで表示し、接続が戻ると自動で更新します", "割り勘のホームと通貨ページは、開いてすぐに金額が出ます", "接続が不安定なときに「グループがない」と表示されたり、ログイン画面に移ったりしなくなりました", "「記録する」の入力途中で離れても、次に開くと続きから入力できます", "パイパイの吹き出しが金額に重ならなくなりました", "エラーの説明をわかりやすくし、小さなボタンを押しやすくしました"],
    en: ["See your bills without a connection: pages show what was there last time, say from when, and update by themselves once you're back online", "The Splitbill home and currency pages now show their numbers right away", "An unstable connection no longer says you have no group or sends you to the sign-in page", "Leave the Add form half filled and it picks up where you left off", "The pie's speech bubble no longer covers amounts", "Clearer error messages, and a few small buttons are easier to tap"]
  },
  {
    version: "1059",
    date: "2026-12-18",
    "zh-Hant": ["修正：英文版「固定收支」的標題在手機上會被截掉；螢幕很窄的手機，每一頁的標題也能完整顯示了"],
    ja: ["修正：画面の幅がとても狭いスマホで、ページのタイトルが途中で切れることがありました"],
    en: ["Fixed: the “Fixed costs” title was cut off on phones. On very narrow phones, every page title now fits too"]
  },
  {
    version: "1058",
    date: "2026-12-18",
    "zh-Hant": ["記一筆、固定收支：項目名稱改成有框、有底色的格子，比較好找"],
    ja: ["「記録する」と「固定費」のフォーム：品目の欄に枠と背景色をつけて、見つけやすくしました"],
    en: ["Add a record and Fixed costs: the item name now sits in a tinted, outlined box, so it's easier to spot"]
  },
  {
    version: "1057",
    date: "2026-12-18",
    "zh-Hant": [
      "記一筆：項目名稱改成必填，並排在最上面第一個填，填完按鍵盤的「下一個」就到金額",
      "固定收支的表單也改成先填品項，再填金額"
    ],
    ja: [
      "「記録する」フォームで、品目が必須になり、いちばん上に移りました。入力してキーボードの「次へ」を押すと金額に進みます",
      "固定費のフォームも、品目、金額の順になりました"
    ],
    en: [
      "Adding an expense: the item name is now required and comes first. Press Next on the keyboard to move on to the amount",
      "The Fixed costs form also asks for the item first, then the amount"
    ]
  },
  {
    version: "1056",
    date: "2026-12-18",
    "zh-Hant": [
      "首頁、幣別頁的內容不會再往下跳：還沒讀到的區塊先把位置留好，比較不會按錯",
      "資料更快出現：一開頁就把整頁要的資料一次問完，不用等好幾趟",
      "網路慢的時候，分帳的頁面也會馬上打開（先開手機裡存的那份，背景再更新）",
      "Android 手機改用內建的中文字，每頁少下載約 1 MB",
      "修正：幣別頁打開時，會閃出已經拿掉的舊按鈕"
    ],
    ja: [
      "ホームと通貨ページの内容が下にずれなくなりました。読み込み中の部分の場所を先に空けておくので、押し間違いが減ります",
      "データが早く表示されます。ページを開いたときに、必要なデータをまとめて一度に読み込みます",
      "通信が遅いときも、割り勘のページがすぐに開きます（端末に保存したページを先に開き、裏で更新します）",
      "Androidでは端末に入っている日本語・中国語の文字を使い、ページごとのダウンロードが約1 MB減りました",
      "修正：通貨ページを開いたときに、なくなったはずの古いボタンが一瞬見えていました"
    ],
    en: [
      "The home and currency pages no longer jump down while loading: space is kept for parts still on their way, so you're less likely to tap the wrong thing",
      "Your data shows up sooner: each page asks for everything it needs at once",
      "Splitbill pages open right away on a slow connection (the copy saved on your phone opens first and updates in the background)",
      "Android phones now use their built-in Chinese font, saving about 1 MB per page",
      "Fixed: old buttons that had been removed flashed when a currency page opened"
    ]
  },
  {
    version: "1055",
    date: "2026-12-18",
    "zh-Hant": [
      "每一頁打開時少下載約四成到七成五的中文字串：每頁只載入自己用得到的",
      "幣別頁、群組首頁打開更快：還沒打開過的視窗先不排版，標題大小一次量完",
      "分類關鍵字表等到要猜分類時才下載",
      "修正：連點派派、拉派派、把派派點裂時，派派又會說話了",
      "派派的大小固定，開頁時不會先小一點再變大"
    ],
    ja: [
      "各ページで読み込む中国語の文字列が約40〜75%減りました。ページごとに使う分だけを読み込みます",
      "通貨ページとグループのホームが速く開くようになりました。まだ開いていない画面はレイアウトを後回しにし、タイトルの大きさもまとめて測ります",
      "カテゴリーのキーワード表は、カテゴリーを推測するときに初めて読み込みます",
      "修正：パイパイを連続でタップしたり、引っ張ったり、ひびが入るまでタップしたときに、パイパイがまた話すようになりました",
      "パイパイの大きさが固定になり、ページを開いたときに小さい状態から大きくなることがなくなりました"
    ],
    en: [
      "Every page downloads about 40–75% less Chinese text: each page loads only what it uses",
      "The currency page and the group home open faster: windows you haven't opened yet are laid out later, and titles are sized in one pass",
      "The category keyword list downloads only when a category needs guessing",
      "Fixed: Pie talks again when you tap it repeatedly, pull it, or tap until it cracks",
      "Pie stays one size, instead of starting smaller when a page opens"
    ]
  },
  {
    version: "1054",
    date: "2026-12-18",
    "zh-Hant": [
      "派派提醒設成「關閉」時，設定裡的圖鑑、衣櫃和「我的照片」也會顯示，照片照樣跨裝置同步",
      "從「關閉」改回溫和或正常，派派馬上回來，不用重新整理",
      "修正：「記一筆」什麼都還沒填時點旁邊關掉，有些手機會出錯",
      "幣別頁打開時少下載約三成的樣式：拍收據的樣式等第一次打開拍收據才下載"
    ],
    ja: [
      "パイパイの通知を「オフ」にしていても、設定の図鑑・クローゼット・「自分の写真」が表示され、写真も端末間で同期されます",
      "「オフ」から穏やか・通常に戻すと、再読み込みなしですぐパイパイが戻ります",
      "修正：「記録する」で何も入力せずに外側をタップして閉じると、一部のスマホでエラーになっていました",
      "通貨ページを開くときに読み込むスタイルが約3割減りました。レシート撮影用のスタイルは初めて開いたときに読み込みます"
    ],
    en: [
      "With Pie's reminders turned off, the collection, wardrobe and My photos still show in settings, and your photos still sync across devices",
      "Switching from Off back to Gentle or Normal brings Pie back right away, without a reload",
      "Fixed: closing Add by tapping outside it before filling anything in caused an error on some phones",
      "The currency page downloads about 30% less styling: the receipt-photo styles load the first time you open it"
    ]
  },
  {
    version: "1053",
    date: "2026-12-18",
    "zh-Hant": [
      "編輯舊的支出和還款，也用跟「記一筆」同一個表單；服務費、個人自付和怎麼分都會照原本的帶回來",
      "只改說明、日期或備註的話，每個人分到的金額維持原樣，不會重新分零頭",
      "分帳設定頁多了「派派」，一點直接到群組設定裡的派派設定",
      "拍收據拆單換成跟「記一筆」一樣的樣子：手機從底部滑上來，「下一步」和「立即記帳」固定在最下面",
      "派派講話時打開視窗，泡泡會先收起來，不再蓋在視窗上面",
      "幣別頁和首頁拿掉用不到的舊表單，要下載的檔案小了不少"
    ],
    ja: [
      "過去の支出や返済の編集も「記録する」と同じフォームに。サービス料・自分だけの分・分け方は元のまま読み込まれます",
      "説明・日付・メモだけを変えた場合、各自の金額はそのまま。端数の割り振りも変わりません",
      "割り勘の設定画面に「パイパイ」を追加。タップするとグループ設定のパイパイ設定へ移動します",
      "レシート写真の割り勘も「記録する」と同じ見た目に。スマホでは下から開き、「次へ」「記録する」は常に一番下に表示",
      "パイパイが話している途中で画面を開くと、吹き出しはいったん隠れ、画面の上に重なりません",
      "通貨ページとホームから使われていない古いフォームを削除。読み込むファイルがかなり小さくなりました"
    ],
    en: [
      "Editing an old expense or repayment now uses the same form as Add. Service charge, items paid by one person and the split come back as they were",
      "If you only change the description, date or note, everyone's share stays exactly the same",
      "Splitbill settings has a new Pie row that takes you straight to Pie's settings in group settings",
      "Splitting a receipt photo now looks like Add: on a phone it slides up from the bottom, and Next and Save stay at the bottom",
      "If Pie is talking when you open a window, the speech bubble hides instead of covering the window",
      "Old unused forms are gone from the currency page and home, so there is noticeably less to download"
    ]
  },
  {
    version: "1052",
    date: "2026-12-17",
    "zh-Hant": [
      "紀錄改成一條時間軸，用「全部・支出・還款」切換；滑到底會自己載入更多，不用翻頁",
      "紀錄每一列不再有 ✎／✕：點一下打開明細，編輯和刪除（可以復原）都在明細裡",
      "支出明細多了「再記一筆一樣的」",
      "派派的提醒接在帳務狀態裡那個人的那一列下面，並寫明是「只算臺幣」還是「含日幣換算」",
      "派派的提醒只在分帳首頁出現；本月累積的線圖收進本月卡片的摺疊裡",
      "臺幣在清單和總額只顯示到元，角分只在支出明細裡看",
      "所有下拉選單和日期、時間欄位都換成一致的樣式，手機上從下方滑出"
    ],
    ja: [
      "履歴はひとつのタイムラインに。「すべて・支出・返済」で切り替え、下までスクロールすると続きを読み込みます",
      "履歴の各行の ✎／✕ をなくしました。タップで詳細が開き、編集と削除（元に戻せます）はそこで",
      "支出の詳細に「同じ内容でもう一件」を追加",
      "派派のリマインドは収支状況のその人の行の下に表示し、「台湾ドルのみ」か「円の換算込み」かを書くようにしました",
      "派派のリマインドは割り勘のホームだけに。今月の累計グラフは今月カードの折りたたみの中へ",
      "台湾ドルは一覧と合計では元単位まで。小数は支出の詳細でだけ表示します",
      "プルダウンと日付・時刻の入力欄をすべて同じデザインに。スマホでは下から出ます"
    ],
    en: [
      "History is now one timeline with All, Expenses and Repayments; it loads more as you scroll instead of using pages",
      "History rows no longer have ✎ and ✕: tap a row to open it, and edit or delete (with undo) from there",
      "Expense details have an “Add again” button",
      "派派’s reminder now sits under that person’s row in your balance, and says whether it counts TWD only or includes yen",
      "派派’s reminder only appears on the Splitbill home; this month’s running-total chart moved into the month card’s fold",
      "TWD amounts in lists and totals are shown in whole dollars; cents appear only in the expense details",
      "Every dropdown, date and time field now has the same design, and opens from the bottom on phones"
    ]
  },
  {
    version: "1051",
    date: "2026-12-17",
    "zh-Hant": [
      "每一頁的底部都一樣了：首頁、總表、＋記一筆、紀錄，右下角換幣別",
      "按 ＋ 先選「支出」或「還款」，同一張表單填完；還款可以一鍵帶入該還的金額",
      "服務費、稅、個人點的東西、備註收在一起，打開就能看到每人要付多少",
      "幣別頁標題只寫幣別名稱，匯率移到綠色卡片裡",
      "左上角「‹ 群組」回群組首頁；首頁多了「分帳設定」",
      "固定收支的表單換成跟記一筆一樣的樣子",
      "派派說話時不會再擋住按鈕",
      "電腦版左邊選單的幣別會跟設定一致"
    ],
    ja: [
      "どのページも下のバーが同じになりました：ホーム・総表・＋記録・履歴、右下で通貨切り替え",
      "＋ で「支出」か「返済」を選んで、ひとつのフォームで入力できます。返済は残りの金額をワンタップで入れられます",
      "サービス料・税・個人の注文・メモはひとまとめに。開くと一人ずついくらか見えます",
      "通貨ページのタイトルは通貨名だけに。レートは緑のカードの中へ",
      "左上の「‹ グループ」でグループのホームへ。ホームに「割り勘の設定」を追加",
      "定期支出のフォームも記録と同じ見た目になりました",
      "派派の吹き出しがボタンをふさがなくなりました",
      "パソコン版の左メニューの通貨が設定と一致するようになりました"
    ],
    en: [
      "Every page now has the same bottom bar: Home, Summary, + Add, History, and the currency switch at the bottom right",
      "Tap + and choose Expense or Repayment on one form; repayments can fill in what is owed with one tap",
      "Service charge, tax, personal items and notes sit together, and show what each person pays",
      "Currency pages are titled with just the currency, and the exchange rate moved into the green card",
      "“‹ Group” at the top left goes back to the group home; the home page has a Splitbill settings button",
      "The recurring form now looks like the Add form",
      "派派’s speech bubble no longer blocks buttons",
      "The currencies in the desktop side menu now match your settings"
    ]
  },
  {
    version: "1050",
    date: "2026-12-17",
    "zh-Hant": [ "「我的款項」綠色卡片右邊的淡色圖案拿掉了" ],
    ja: [ "「自分の収支」の緑のカード右側にあった薄い模様を取りました" ],
    en: [ "The faint pattern on the right of the green “My Balance” card is gone" ]
  },
  {
    version: "1049",
    date: "2026-12-17",
    "zh-Hant": [ "群組、分帳、行程的字級、圓角和陰影統一成同一套", "首頁的金額如果包含外幣，旁邊會寫「含日幣換算」", "深色模式的「收到了」等幾處太淡的字改清楚了", "手機上的行程地圖先縮小，點一下放大" ],
    ja: [ "グループ・割り勘・旅程の文字サイズ、角丸、影を統一しました", "ホームの金額に外貨が含まれるときは「換算込み」と表示します", "ダークモードの「受け取った」など、読みにくい文字を見やすくしました", "スマホの旅程の地図は小さく表示され、タップで広がります" ],
    en: [ "Groups, Splitbill and trips now share one set of text sizes, corners and shadows", "Amounts on the home page say when they include converted foreign currency", "Text that was hard to read, such as the “Received” button in dark mode, is clearer", "On phones the trip map starts small; tap to expand it" ]
  },
  {
    version: "1048",
    date: "2026-12-17",
    "zh-Hant": [ "群組首頁的分帳上面多了搜尋：帳目、還款、活動、投票、想去清單和行程一次找", "行程的「⋯」可以「複製成新行程」：選新的出發日，安排、景點和行李清單照搬" ],
    "ja": [ "グループのホーム、割り勘の上に検索を追加：支払い、返済、イベント、投票、行きたいリスト、旅行をまとめて探せます", "旅行の「⋯」から「コピーして新しい旅行を作る」：新しい出発日を選ぶと、予定、スポット、持ち物リストを引き継ぎます" ],
    "en": [ "Search on the group home, above the bill splitting section: expenses, repayments, events, polls, the wish list and trips in one place", "“Copy to a new trip” in a trip’s ⋯ menu: pick a new start date and keep the plans, places and packing list" ]
  },
  {
    version: "1046",
    date: "2026-12-17",
    "zh-Hant": [ "「關於」頁和隱私權政策更新：通知只在 App 內的鈴鐺，並寫明通知和投票照片保留多久" ],
    "ja": [ "「アプリについて」とプライバシーポリシーを更新：通知はアプリ内のベルのみで、通知と投票写真の保存期間を明記しました" ],
    "en": [ "Updated the About page and privacy policy: notifications stay in the in-app bell, and how long notifications and poll photos are kept is spelled out" ]
  },
  {
    version: "1045",
    date: "2026-12-16",
    "zh-Hant": [
      "修正投票選項的照片傳不上去",
      "網路斷掉時，群組首頁會留著原本的內容，不再變成空的；換群組時也不會混到另一個群組的資料",
      "成員頁讀不到金額時會直接說明，不再顯示「沒有欠款」",
      "行程頁的「大家一起帶」不會再因為登入放太久而不見",
      "文字顏色更清楚，窄螢幕的標題和金額不再擠在一起，隱私權政策補上投票、想去清單和行程"
    ],
    "ja": [
      "投票の選択肢に写真を追加できない問題を修正しました",
      "通信が切れてもグループのホームの内容が消えなくなり、グループを切り替えたときに別のグループの情報が混ざることもなくなりました",
      "メンバーページで金額を読み込めないときは、「貸し借りなし」ではなくその旨を表示します",
      "旅行ページの「みんなで持っていくもの」が、ログインから時間がたつと消える問題を修正しました",
      "文字を読みやすくし、幅の狭い画面でタイトルと金額が重ならないようにしました。プライバシーポリシーに投票、行きたいリスト、旅行を追加しました"
    ],
    "en": [
      "Fixed: photos on poll options can be uploaded again",
      "The group home keeps what it was showing when the connection drops, and switching groups no longer mixes in another group's data",
      "The members page says so when balances can't be loaded, instead of showing “All settled”",
      "“Who brings what” on trip pages no longer disappears when you signed in a while ago",
      "Clearer text colors, no more crowded titles and amounts on narrow screens, and the privacy policy now covers polls, the wish list and trips"
    ]
  },
  {
    version: "1044",
    date: "2026-12-16",
    "zh-Hant": [ "修正派派切換到「我的照片」後又跳回派派", "想去清單可以自己新增類別，已經加入的地點也能改類別", "群組首頁拿掉「等你處理」，還沒投的票和還沒報名的活動回到「活動與投票」，排在最前面", "年度回顧固定放在群組首頁最上面" ],
    "ja": [ "パイパイを「自分の写真」に切り替えても元に戻ってしまう問題を修正しました", "行きたいリストに自分で種類を追加でき、追加済みの場所の種類も変えられます", "グループのホームから「あなたの対応待ち」をなくし、未投票と未申込は「イベントと投票」の先頭に戻しました", "年間ふりかえりを、グループのホームの一番上に固定しました" ],
    "en": [ "Fixed: switching Pie to “My photos” no longer jumps back", "Add your own types to the wish list, and change the type of places already on it", "“Waiting for you” is gone from the group home. Polls to vote in and events to join are back at the top of their own section", "The year in review now always sits at the top of the group home" ]
  },
  {
    version: "1043",
    date: "2026-12-16",
    "zh-Hant": [
      "群組首頁最上面多了「等你處理」：還沒投的票、還沒報名的活動、要確認的還款和該還的錢放在一起",
      "新增「想去清單」：先把想去的地方記下來，可以抽一個、拿去投票或直接開活動，也能抽一位成員",
      "新增「旅行回憶」：自動整理行程那幾天的帳，看每天去哪、花了多少"
    ],
    "ja": [
      "グループのホームの一番上に「あなたの対応待ち」を追加：未投票、未申込のイベント、確認待ちの返済、支払いをまとめて表示します",
      "「行きたいリスト」を追加：行きたい場所をメモして、抽選、投票、イベント作成ができます。メンバーの抽選もできます",
      "「旅の思い出」を追加：旅行期間の支出を自動でまとめ、毎日の行き先と金額を振り返れます"
    ],
    "en": [
      "The group home now starts with “Waiting for you”: polls to vote in, events to join, repayments to confirm and money you owe",
      "New wish list: save places you want to go, then draw one, put them to a vote or start an event. You can draw a member too",
      "New trip memories: expenses from the days of a trip are gathered on their own, so you can see where you went and what it cost"
    ]
  },
  {
    version: "1042",
    date: "2026-12-16",
    "zh-Hant": [
      "群組首頁一打開就能按：先顯示手機裡存的畫面，不再灰一段時間，餘額、投票、活動和行程在背景同時更新"
    ],
    "ja": [
      "グループのホームを開いたらすぐ操作できるように：端末に保存した画面を薄くせずに表示し、残高・投票・イベント・旅行は裏でまとめて更新します"
    ],
    "en": [
      "You can tap the group home as soon as it opens: the saved page shows without going gray, while balances, polls, events and trips update in the background"
    ]
  },
  {
    version: "1041",
    date: "2026-12-16",
    "zh-Hant": [
      "第一次打開和更新後的下載量變少，開得更快",
      "App 出錯時會自動回報錯誤訊息，方便找出問題；不會記錄帳目和留言（隱私權政策已補上說明）"
    ],
    "ja": [
      "初回と更新後のダウンロード量を減らし、表示を速くしました",
      "アプリでエラーが起きると自動で報告し、不具合を見つけやすくしました。会計やコメントは記録しません（プライバシーポリシーに追記）"
    ],
    "en": [
      "Less to download on the first visit and after updates, so pages open faster",
      "The app now reports its own errors so problems can be found; expenses and comments are never recorded (see the privacy policy)"
    ]
  },
  {
    version: "1040",
    date: "2026-12-16",
    "zh-Hant": [
      "編輯投票可以改更多設定：提早定案、誰可以投、複選最多幾個、截止前提醒和數字的單位",
      "投過票的人不能從名單拿掉；中途加進來的人會收到通知"
    ],
    "ja": [
      "投票の編集で変えられる設定が増えました：早めに決定、投票できる人、複数選択の上限、締め切り前のリマインド、数字の単位",
      "投票済みの人はリストから外せません。途中で加えた人には通知が届きます"
    ],
    "en": [
      "Editing a poll now covers more settings: end early, who can vote, the pick limit, the deadline reminder and a number’s unit",
      "People who already voted can’t be removed; anyone you add gets a notification"
    ]
  },
  {
    version: "1039",
    date: "2026-12-15",
    "zh-Hant": [
      "發起投票時，「要投什麼」改成下拉選單，畫面更短",
      "選項旁的照片和連結合成一個「＋」，點了再選要加哪個",
      "「誰可以投」的兩個按鈕平分寬度"
    ],
    "ja": [
      "投票を作るときの「何を投票する？」をプルダウンにして、画面をすっきり",
      "選択肢の写真とリンクを「＋」ひとつにまとめ、押してから選べるように",
      "「投票できる人」の 2 つのボタンを同じ幅に"
    ],
    "en": [
      "When starting a poll, “What to vote on” is now a dropdown, so the form is shorter",
      "An option’s photo and link buttons are now one “+” that asks which to add",
      "The two “Who can vote” buttons share the width evenly"
    ]
  },
  {
    version: "1038",
    date: "2026-12-15",
    "zh-Hant": [
      "投票改成選好再按「送出投票」才算數；改了票會變成「更新投票」，按「取消」就回到原本的選擇",
      "發起人可以編輯投票：改問題、可以選多個、盲投、匿名和截止時間（匿名開了就不能關）",
      "截止時間的「自訂」簡化成一個日期、一個時間",
      "否決票只有一般投票才有，排序、滑卡、對決不能開",
      "盲投出結果後先蓋住，點一下才翻開揭曉；群組首頁和投票列表也不會先寫出誰贏",
      "新的投票型式：是／否快問（可加棄權）、數字（例如每人預算，揭曉看中位數和範圍）",
      "新的投票方式：評分（每個選項 1～5 顆星）、點數分配（每人 10 點）",
      "新設定：提早定案（過半數或幾票就結束）、指定誰可以投、複選最多幾個、截止前一小時提醒還沒投的人",
      "選項可以附連結"
    ],
    "ja": [
      "投票は選んでから「投票する」を押したときに保存されるように。変更後は「投票を更新」、「キャンセル」で元に戻せます",
      "作成者が投票を編集できるように：質問、複数選択、ブラインド、匿名、締め切り（匿名はオフにできません）",
      "締め切りの「カスタム」を日付と時刻だけのシンプルな形に",
      "拒否票は通常の投票だけに。ランキング・スワイプ・対決では使えません",
      "ブラインド投票の結果は最初は隠れていて、タップすると発表されます。ホームや一覧にも先に勝者は出ません",
      "新しい投票の種類：賛成／反対（棄権も可）、数字（一人あたりの予算など。発表後に中央値と範囲）",
      "新しい投票方法：評価（各選択肢に星 1～5）、ポイント配分（一人 10 ポイント）",
      "新しい設定：早めに決定（過半数や指定の票数で終了）、投票できる人の指定、複数選択の上限、締め切り 1 時間前のリマインド",
      "選択肢にリンクを付けられるように"
    ],
    "en": [
      "Votes now count only when you tap “Submit vote”; after a change it says “Update vote”, and “Cancel” puts your picks back",
      "Whoever started a poll can edit it: the question, multiple choice, blind, anonymous and the deadline (anonymous can’t be turned off)",
      "A custom deadline is now just one date and one time",
      "Veto votes are only for regular polls, not ranked, swipe or head-to-head",
      "A blind poll’s result starts covered; tap to reveal it. The group home and poll list don’t give away the winner first",
      "New poll types: yes/no (with optional abstain) and number (like a budget per person; the reveal shows the median and range)",
      "New ways to vote: rating (1–5 stars per option) and points (everyone spreads 10 points)",
      "New settings: end early at a majority or a vote count, choose who can vote, cap how many picks, and remind non-voters an hour before the deadline",
      "Options can carry a link"
    ]
  },
  {
    version: "1036",
    date: "2026-12-15",
    "zh-Hant": [
      "派派「我的照片」跨裝置同步修好了：在一台切成我的照片，另一台換照片或調配件時，不會再把它切回派派；連按切換時以最後一次為準",
      "以前調好的配件位置會跟著照片同步，換裝置後配件不會跑掉",
      "投票時點選項不會再整頁閃一下，只有剛點的那個打勾會彈一下",
      "沒開「大家可以加選項」的投票，誰都不能再加選項，發起人也一樣",
      "年度回顧的大字帳名縮小一點，結尾的引號不會自己掉到下一行"
    ],
    "ja": [
      "パイパイの「自分の写真」の端末間同期を修正：ある端末で写真に切り替えた後、別の端末で写真やアクセサリーを変えてもパイパイに戻らなくなりました。続けて切り替えたときは最後の操作が反映されます",
      "以前に調整したアクセサリーの位置も写真と一緒に同期され、別の端末でずれなくなりました",
      "投票で選択肢を押してもページ全体がちらつかなくなりました",
      "「誰でも選択肢を追加できる」がオフの投票は、作成者も含めて誰も選択肢を追加できなくなりました",
      "年間ふりかえりの大きな文字を少し小さくし、閉じかっこだけが次の行に落ちないように"
    ],
    "en": [
      "Fixed Pie’s “My photos” sync: after you switch to your photos on one device, changing a photo or accessory on another no longer switches it back to Pie, and quick repeated taps keep the last choice",
      "Accessory positions you set before now sync with the photos, so they stay in place on your other devices",
      "Tapping an option in a poll no longer makes the whole page flash",
      "When “Anyone can add options” is off, nobody can add options to the poll, including whoever started it",
      "Big titles in the year in review are a little smaller, so the closing quote mark no longer drops to its own line"
    ]
  },
  {
    version: "1035",
    date: "2026-12-14",
    "zh-Hant": [
      "投票多了三種方式：排序（排前三名算分）、滑卡（右滑可以、左滑不行）、對決（兩兩淘汰選出冠軍）",
      "可以開「否決票」：每人一張「我絕對不要」，被否決的選項直接出局",
      "挑地點可以搜尋位置：打店名就會跳出建議（也可以打「店名 地區」），投票頁會有地圖標出每個候選地點，還能看離你多遠、一鍵導航",
      "挑日期可以選每天、只要平日、只要週末，或在月曆上自己勾要的日子",
      "選項可以放圖片；投票結束 3 個月後圖片會自動刪除",
      "截止時間多了「1 小時」「明天中午」；「自訂」可以直接點哪一天、幾點，下面會寫還有多久",
      "群組首頁改成：分帳 → 活動與投票／旅遊行程 → 最近動態 → 設定；沒有活動時點那一塊就到活動頁",
      "年度回顧搬到群組首頁，放在分帳上面（12/15 起出現）；一開始先看這一年的旅遊、活動和投票，再看分帳",
      "群組設定多了「一般」：深色模式、語言、節日裝飾、下載 App 和版本都在這裡，所有功能共用",
      "節日裝飾全部重畫成繪本風：手繪墨線、淡水彩天空和紙紋，角色都有小臉；群組和分帳的每一頁都一樣，手機上插畫排在頁首下方，不會擋到標題",
      "派派現在遍佈整個 App：群組首頁、投票、活動、成員、群組設定都有派派，會提醒你還沒投的投票、還沒報名的活動、快出發的旅遊；派派的設定搬到群組設定的「一般」",
      "年度回顧換成群組的標誌，封面是「你與群組的一年」，收據統整這一年的記帳、旅遊、活動和投票；節日頁首插畫改在頁首下方，底部用漸層淡進頁面；子頁面標題確實置中"
    ],
    "ja": [
      "投票方法が3つ増えました：順位（上位3つに点数）、スワイプ（右でOK・左でNG）、トーナメント（2つずつ勝ち抜き）",
      "「拒否票」を使えるように：1人1枚の「これだけは無理」で、その選択肢は脱落",
      "場所の投票で位置を検索できるように：店名を入力すると候補が出ます（「店名 地域」でも可）。投票ページの地図に候補地を表示し、現在地からの距離やナビも",
      "日程の投票で、毎日・平日のみ・週末のみ、またはカレンダーで日付を自分で選べるように",
      "選択肢に画像を付けられます。投票終了から3か月で画像は自動削除",
      "締め切りに「1時間」「明日の正午」を追加。「日時を指定」では日付と時刻をタップで選べ、残り時間も表示",
      "年間ふりかえりはグループのホームの割り勘の上に移動（12/15 から表示）。最初にこの一年の旅行・イベント・投票、そのあと割り勘",
      "グループ設定に「一般」を追加：ダークモード・言語・季節の飾り・アプリのダウンロードとバージョンはここで全機能共通に。",
      "季節の飾りを絵本風に描き直し：手描きの線、淡い水彩の空と紙の質感、キャラクターには顔も。グループと割り勘の全ページで同じ見た目、スマホではイラストをヘッダーの下に並べてタイトルを隠さない",
      "パイパイがアプリ全体に：グループのホーム・投票・イベント・メンバー・グループ設定にも登場し、未投票の投票・未登録のイベント・もうすぐの旅行を教えてくれます。パイパイの設定はグループ設定の「一般」へ",
      "年間ふりかえりはグループのマークに。表紙は「あなたとグループの一年」、レシートには一年の記録・旅行・イベント・投票をまとめて。季節のイラストはヘッダーの下に移し、下はグラデーションでページになじむように。サブページのタイトルを中央に",
      "グループのホームを 割り勘 → イベントと投票／旅行 → 最近の動き → 設定 の順に。イベントがないときはそのカードからイベントページへ"
    ],
    "en": [
      "Three new ways to vote: Ranked (points for your top three), Swipe (right for yes, left for no) and Head-to-head (knockout to a champion)",
      "Turn on Veto: everyone gets one “absolutely not”, and a vetoed option is out",
      "Place polls can search for locations: suggestions appear as you type a name (or “name area”), and the poll shows them on a map, with distance from you and directions",
      "Date polls can use every day, weekdays only, weekends only, or days you pick on a calendar",
      "Options can have pictures; they're deleted automatically 3 months after the poll ends",
      "New deadlines: 1 hour and Tomorrow noon; Custom lets you tap a day and a time and shows how long is left",
      "Your year in review moved to the group home, above Split bill (from Dec 15). It opens with this year's trips, events and polls, then your bills",
      "Group settings has a new General tab for dark mode, language, holiday decorations, the app download and version, shared by every feature",
      "Holiday decorations are redrawn as a picture book: hand-drawn ink lines, soft watercolor skies and paper grain, with little faces on the characters. Every group and Split bill page looks the same, and on phones the art sits below the header so it never covers the title",
      "Pie is now everywhere: the group home, polls, events, members and group settings. Pie reminds you about polls you haven’t voted in, events you haven’t joined and trips coming up. Pie settings moved to the General tab in group settings",
      "The year in review uses the group mark, the cover reads “Your year with” your group, and the receipt sums up the year’s bills, trips, events and polls. Holiday art now sits below the header and fades into the page, and sub-page titles are truly centered",
      "The group home now goes Split bill → Events & polls / Trips → Recent activity → Settings; with no events yet, the card opens the events page"
    ]
  },
  {
    version: "1034",
    date: "2026-12-14",
    "zh-Hant": [
      "還款預覽改成一張小表：只看你們兩人之間，「現在」和「記了之後」並排，數字跟債務關係表一致",
      "對方也欠你的時候會提醒可以先一鍵抵銷，少付或不用付現金",
      "付款人、收款人選反時會提示，按「對調」就換過來",
      "從債務關係表跳到還款時，預覽也會直接出現"
    ],
    "ja": [
      "返済プレビューを小さな表に：2人の間だけを「現在」と「記録後」で並べて表示し、貸し借り表と同じ数字に",
      "相手もあなたに借りがあるときは、先に相殺すれば現金が少なく（または不要に）なることをお知らせ",
      "支払う人と受け取る人が逆のときはお知らせし、「入れ替える」で切り替え",
      "貸し借り表から返済に移ったときもプレビューがすぐ表示されます"
    ],
    "en": [
      "The repayment preview is now a small table for just the two of you, Now beside After, matching the debt table",
      "When the other person also owes you, it suggests offsetting first so you pay less cash or none",
      "If payer and receiver look reversed, it says so and offers a Swap button",
      "Jumping from the debt table to a repayment now shows the preview right away"
    ]
  },
  {
    version: "1033",
    date: "2026-12-14",
    "zh-Hant": [
      "群組首頁更清爽：每區標題前一個小圖示、後面一條線，不再靠顏色區分",
      "分帳卡改成白底，只有金額帶顏色",
      "只有一趟行程時，「旅遊行程」標題和「＋」放在大卡上面",
      "活動與投票只留一個「＋」，點開再選要開活動還是發起投票",
      "分帳統計的「星期幾」格子在手機上看得到金額，一萬以上會縮寫"
    ],
    "ja": [
      "グループホームをすっきり：各セクションの見出しに小さなアイコンと線を付け、色分けはやめました",
      "割り勘カードは白地にし、金額だけに色を付けました",
      "旅行が1件だけのときは「旅行」の見出しと「＋」を大きなカードの上に表示",
      "イベントと投票の「＋」は1つにまとめ、開いてからイベントか投票かを選べます",
      "割り勘統計の曜日マスがスマホでも金額まで見えるように。1万以上は省略表記に"
    ],
    "en": [
      "Cleaner group home: each section heading has a small icon and a rule instead of its own color",
      "The split bill card is now white, with only the amount in color",
      "With just one trip, the Trips heading and its + sit above the big trip card",
      "Events & polls now have a single +; open it to choose an event or a poll",
      "The day-of-week boxes in split bill stats now show the amount on phones, abbreviating 10,000 and up"
    ]
  },
  {
    version: "1032",
    date: "2026-12-14",
    "zh-Hant": [
      "群組首頁的區塊標題改成粗體，後面拉一條細線，新增按鈕縮成小圓鈕，各區分得更清楚"
    ],
    "ja": [
      "グループホームのセクション見出しを太字にして細い線を添え、追加ボタンは小さな丸ボタンに。区切りがわかりやすくなりました"
    ],
    "en": [
      "Section headings on the group home are now bold with a thin rule, and add buttons are small round buttons, so sections are easier to tell apart"
    ]
  },
  {
    version: "1031",
    date: "2026-12-14",
    "zh-Hant": [
      "群組首頁在電腦上改成「分帳置頂」：分帳變成整條寬條放在最上面，應收是綠色、應付是紅色，數字更大",
      "左上角的返回鍵會回到你剛才的頁面（例如從設定進成員頁，返回就回設定）；直接打開的頁面才回群組首頁",
      "只有一趟行程時，「新行程」按鈕緊接在行程卡片下面",
      "成員頁的邀請連結排在「邀請連結」底下，看得出是同一組；各區間距拉開，比較好讀"
    ],
    "ja": [
      "パソコンのグループホームは「割り勘を一番上に」：割り勘が横長の帯になり、受け取りは緑・支払いは赤で、金額も大きく表示",
      "左上の戻るボタンは直前のページに戻ります（設定からメンバーページを開いたら設定へ）。直接開いたページだけグループホームへ",
      "旅行が1つだけのときは「新しい旅行」ボタンを旅行カードのすぐ下に",
      "メンバーページの招待リンクは「招待リンク」の下にまとめて表示。セクションの間隔も広げて読みやすく"
    ],
    "en": [
      "On computers, the group home now puts Split bill first: a full-width band at the top, green when you’re owed and red when you owe, with bigger numbers",
      "The back button now returns to the page you came from (e.g. Settings → Members → back to Settings); pages opened directly still go to the group home",
      "With only one trip, the New trip button sits right under the trip card",
      "Invite links on the Members page now sit under “Invite link” as one group, with more space between sections"
    ]
  },
  {
    version: "1030",
    date: "2026-12-14",
    "zh-Hant": [
      "邀請碼改成大寫、分兩段顯示，比較好唸；輸入時大小寫和空格都沒關係",
      "成員頁可以直接打開邀請 QR Code",
      "有人認領還沒註冊的成員時，成員頁會標出來，管理員可以直接同意或拒絕",
      "邀請連結的「撤銷」收進「⋯」選單，「移出群組」移到最下面，比較不會按錯",
      "還沒註冊的成員也搬到成員頁：在清單下面新增，點開成員就能說「這是我」、撤回或刪除",
      "設定的「群組」分頁變簡單了：邀請碼、QR Code 和成員管理都改到「成員與邀請」"
    ],
    "ja": [
      "招待コードを大文字・2つに区切って表示。入力時は大文字小文字やスペースを気にしなくてOK",
      "メンバーページから招待QRコードを直接開けるように",
      "未登録メンバーへの引き継ぎ申請がメンバーページに表示され、管理者がその場で承認・却下できます",
      "招待リンクの「取り消す」は「⋯」メニューに、「グループから外す」は一番下に移動し、押し間違いを防ぎます",
      "未登録メンバーもメンバーページへ。一覧の下から追加でき、メンバーを開くと「これは自分」・取り下げ・削除ができます",
      "設定の「グループ」タブをすっきり：招待コード・QRコード・メンバー管理は「メンバーと招待」にまとめました"
    ],
    "en": [
      "Invite codes now show in capitals, split in two for easier reading — case and spaces don’t matter when typing",
      "Open the invite QR code right from the Members page",
      "Pending member claims are flagged on the Members page, and admins can approve or decline there",
      "“Revoke” moved into the ⋯ menu and “Remove from group” sits at the bottom, so they’re harder to tap by mistake",
      "Members who haven’t signed up moved to the Members page too: add them below the list, and open one to say “This is me”, withdraw, or delete",
      "The Group tab in Settings is simpler: invite code, QR code and member management now live under “Members & invites”"
    ]
  },
  {
    version: "1029",
    date: "2026-12-13",
    "zh-Hant": [
      "新的「成員」頁：從群組首頁的成員頭像進去，看得到每個人的應收應付、參加過幾次活動、收款帳戶",
      "邀請連結：可以設 1、7、30 天到期，或只能用一次；用不到了可以撤銷",
      "管理員可以重設邀請碼，舊的邀請碼和 QR Code 會立刻失效",
      "建立者可以設定最多 3 位管理員，幫忙移出成員、同意認領",
      "建立者可以把群組轉讓給別人；建立者退出時會優先交給管理員"
    ],
    "ja": [
      "新しい「メンバー」ページ：グループのホームのメンバーアイコンから、各自の貸し借り・イベント参加回数・受取口座を確認できます",
      "招待リンク：1・7・30日の期限や、1回限りに設定可能。不要になったら取り消せます",
      "管理者は招待コードを再発行できます。古いコードとQRコードはすぐ使えなくなります",
      "作成者は管理者を3人まで指定でき、メンバーを外したり引き継ぎを承認したりできます",
      "作成者はグループを他の人に譲れます。作成者が退出すると管理者に優先して引き継がれます"
    ],
    "en": [
      "New Members page: tap the member avatars on the group home to see everyone’s balance, events joined and payment accounts",
      "Invite links: expire in 1, 7 or 30 days, or work only once; revoke them when you’re done",
      "Admins can reset the invite code — the old code and QR code stop working right away",
      "The owner can name up to 3 admins to help remove members and approve claims",
      "The owner can transfer the group; if the owner leaves, an admin takes over first"
    ]
  },
  {
    version: "1028",
    date: "2026-12-13",
    "zh-Hant": [
      "活動頁可以切換成月曆：有活動的日子有點，點一天只看那天的活動",
      "活動卡「⋯」裡多了「分享」，可以直接傳到 LINE 或複製連結",
      "最近動態依日期分成「今天、昨天、日期」",
      "活動的報名頭像跟群組首頁同一個樣子",
      "登出移到「群組與帳號設定 › 帳號」最下面",
      "月曆上點沒有活動的日子，可以直接「在這天開活動」",
      "投票頁的「已結束」先列最近 3 個，其餘按「顯示全部」",
      "深色模式下月曆和選單的顏色更清楚"
    ],
    "ja": [
      "イベントをカレンダー表示に切り替え可能に。イベントがある日に点が付き、日付をタップでその日だけ表示",
      "イベントカードの「⋯」に「共有」を追加。LINE に送ったりリンクをコピーできます",
      "最近のアクティビティを「今日・昨日・日付」で区切って表示",
      "イベント参加者のアイコンをグループのホームと同じデザインに",
      "ログアウトは「グループとアカウント設定 › アカウント」の一番下に移動",
      "カレンダーでイベントのない日をタップすると、その日にイベントを作成できます",
      "終了した投票は最新 3 件だけ表示し、残りは「すべて表示」で",
      "ダークモードでカレンダーとメニューが見やすく"
    ],
    "en": [
      "Events can switch to a calendar: days with events get a dot, tap a day to see just that day",
      "The event “⋯” menu has Share, to send it to LINE or copy the link",
      "Recent activity is grouped into Today, Yesterday and earlier dates",
      "Event sign-up avatars now match the group home",
      "Log out moved to the bottom of Group & account settings › Account",
      "Tap an empty day in the calendar to start an event on that day",
      "Finished polls show the latest 3, with “Show all” for the rest",
      "Calendar and menu colors are clearer in dark mode"
    ]
  },
  {
    version: "1027",
    date: "2026-12-13",
    "zh-Hant": [
      "邀請碼直接放大顯示，點整列就複製，按鈕會變成「已複製」",
      "換信箱後，電子信箱那列會顯示「等待確認」和「重寄確認信」",
      "裁切大頭貼的視窗換成新樣子：看得到頭像實際的圓形範圍，按鈕改叫「使用這張」",
      "活動卡的「結算成帳目、編輯、取消活動、加入行事曆」收進右上角「⋯」，卡片短很多",
      "「發起投票」和「開活動」都放在清單上面同一個位置",
      "群組首頁：區塊標題旁的「＋」按鈕變小、對齊；只有一趟行程時不再出現空的「旅遊行程」標題"
    ],
    "ja": [
      "招待コードを大きく表示。行をタップするとコピーされ、ボタンが「コピー済み」に変わります",
      "メールアドレス変更後は「確認待ち」と「確認メールを再送」が表示されます",
      "アイコンの切り抜き画面を新デザインに。実際の丸い範囲が分かり、ボタンは「この写真を使う」に",
      "イベントカードの「精算・編集・中止・カレンダーに追加」を右上の「⋯」にまとめ、カードがすっきり",
      "「投票を作成」と「イベント作成」を一覧の上の同じ位置に",
      "グループのホーム：見出し横の「＋」ボタンを小さく揃え、旅行が1件だけのときは空の「旅行」見出しを出さないように"
    ],
    "en": [
      "Your invite code is shown large; tap the row to copy it and the button shows “Copied”",
      "After changing your email, the row shows it’s waiting for confirmation, with a Resend button",
      "The avatar crop dialog is redesigned: you can see the actual round area, and the button now says “Use photo”",
      "Event cards tuck Settle, Edit, Cancel and Add to calendar into a “⋯” menu, so they’re much shorter",
      "“New poll” and “New event” now sit in the same spot above the list",
      "Group home: smaller, aligned “+” buttons next to section titles, and no empty Trips heading when your only trip is already shown on top"
    ]
  },
  {
    version: "1026",
    date: "2026-12-13",
    "zh-Hant": [
      "手機上「開新活動」「結算成帳目」改成整個畫面，往下捲時內容不會從標題上面露出來",
      "「活動｜投票」切換更順：白色那塊會滑過去，清單先顯示上次的內容、再換成最新的，不再像整頁重新整理",
      "報名、取消報名按下去馬上變（自己的頭像立刻出現），不用等網路",
      "群組首頁在最上面往下拉可以重新整理",
      "「活動｜投票」「群組｜帳號」可以左右滑來切換"
    ],
    "ja": [
      "スマホでは「イベント作成」「精算」が全画面に。スクロールしても内容がタイトルの上にはみ出しません",
      "「イベント｜投票」の切り替えがなめらかに：白い部分がスライドし、前回の一覧をすぐ表示してから最新に更新します",
      "参加・参加取り消しはタップした瞬間に反映（自分のアイコンがすぐ表示）",
      "グループのホームは一番上で下に引っ張ると更新",
      "「イベント｜投票」「グループ｜アカウント」は左右スワイプで切り替え"
    ],
    "en": [
      "On phones, New event and Settle now open full screen, and content no longer peeks above the title while scrolling",
      "Switching Events/Polls is smoother: the highlight slides over, and the list shows what you saw last, then updates",
      "Joining or leaving an event shows instantly (your avatar appears right away)",
      "Pull down at the top of the group home to refresh",
      "Swipe left or right to switch Events/Polls and Group/Account"
    ]
  },
  {
    version: "1025",
    date: "2026-12-13",
    "zh-Hant": [
      "帳號設定重新整理：分頁改成跟活動／投票一樣的樣子，電腦版標題跟內容對齊",
      "頭像右下角多了相機圖示，還沒有相片時點頭像就能直接選相片",
      "刪除帳號改用 App 裡的確認視窗，打出確認字才按得下去；「銷毀帳號」改叫「刪除帳號」，說明也寫短了",
      "修改密碼：按 Enter 就能存，存好會自動關掉；已連結的 Google／Discord 會標「已連結」",
      "帳號分頁多了「登出」"
    ],
    "ja": [
      "アカウント設定を整理：タブをイベント／投票と同じデザインに。PCではタイトルと内容の位置を揃えました",
      "アイコン右下にカメラマークを追加。写真がまだない時はアイコンをタップするとすぐ写真を選べます",
      "アカウント削除はアプリ内の確認画面に。確認の言葉を入力するとボタンが押せます。説明文も短くしました",
      "パスワード変更：Enterで保存でき、保存後は自動で閉じます。連携済みのGoogle／Discordには「連携済み」と表示",
      "アカウントタブに「ログアウト」を追加"
    ],
    "en": [
      "Account settings tidied up: the tabs now match Events/Polls, and on desktop the title lines up with the content",
      "A camera badge on your avatar; with no photo yet, tap the avatar to pick one",
      "Deleting your account now uses an in-app dialog where you type a word to confirm, with a shorter explanation",
      "Change password: press Enter to save and the dialog closes on success; linked Google/Discord accounts show “Linked”",
      "Sign out is now on the Account tab"
    ]
  },
  {
    version: "1024",
    date: "2026-12-13",
    "zh-Hant": [
      "開活動、結算的視窗換成跟發起投票一樣的樣子：費用怎麼算改成兩張卡片，主按鈕在最下面",
      "群組首頁：第一次打開先出現版面輪廓；還沒有活動、行程、動態時，直接給「開活動」「發起投票」「建立第一個行程」的按鈕",
      "寬螢幕上，最近動態固定在右邊的側欄",
      "群組首頁、活動、投票、設定之間換頁會淡入淡出；認領、打勾、投票、餘額變動都有小動畫（手機開了「減少動態效果」就只淡入）",
      "更新內容不再跳出通知，想看可以到設定的「最新更新項目」"
    ],
    "ja": [
      "イベント作成と精算の画面を投票作成と同じデザインに。費用の決め方は2枚のカードから選べます",
      "グループのホーム：初回は読み込み中のレイアウトを表示。イベント・旅行・できごとがまだない時は「イベントを作成」「投票を作成」「最初の旅行を作成」ボタンを表示",
      "広い画面では、最近のできごとが右側に固定されます",
      "ホーム・イベント・投票・設定の切り替えがなめらかに。担当・チェック・投票・残高の変化に小さなアニメーション（「視差効果を減らす」がオンならフェードのみ）",
      "アップデート内容のお知らせは表示されなくなりました。設定の「最新アップデート内容」で確認できます"
    ],
    "en": [
      "New event and settle-up windows now match the poll form: pick how the cost is split from two cards, with the main button at the bottom",
      "Group home: a page outline shows while it first loads; with no events, trips or activity yet you get buttons to start one right there",
      "On wide screens, recent activity stays pinned in a sidebar on the right",
      "Moving between the group home, events, polls and settings fades smoothly; claiming, ticking, voting and balance changes animate (just a fade if Reduce Motion is on)",
      "Update notes no longer pop up — find them under “What’s new” in Settings"
    ]
  },
  {
    version: "1023",
    date: "2026-12-12",
    "zh-Hant": [
      "活動卡片下面多了「要帶什麼」：大家一起列清單，按「我來」就認領，準備好打勾。旅遊行程的行李清單頁最下面也有一份「大家一起帶」",
      "群組首頁多了「最近動態」：誰記了帳、還款、報名、發起投票，一眼看完",
      "活動前一天會提醒有報名的人；報名截止當天，會提醒還沒回覆的人"
    ],
    "ja": [
      "イベントのカードに「持ち物」リストができました。「担当する」で引き受け、準備できたらチェック。旅程の持ち物ページの一番下にも、みんなで使うリストがあります",
      "グループのホームに「最近のできごと」：誰が記録・返済・参加・投票作成したかが一目でわかります",
      "イベントの前日に参加者へ、申込締切の当日にまだ返事していない人へお知らせします"
    ],
    "en": [
      "Events now have a “Who brings what” list: tap “I’ll do it” to claim something and tick it when it’s ready. Trip packing pages have a shared list at the bottom too",
      "The group home shows recent activity: who added expenses, paid back, signed up or started polls",
      "People who signed up get a reminder the day before an event, and anyone who hasn’t answered gets one on the sign-up deadline"
    ]
  },
  {
    version: "1022",
    date: "2026-12-12",
    "zh-Hant": [
      "活動搬到群組首頁了：跟投票放在同一區「活動與投票」，還沒報名的活動和還沒投的投票排最前面，按「報名」直接到那個活動",
      "首頁可以直接開活動或發起投票；有人報名、改活動時首頁會馬上更新。Splitbill 裡的活動入口拿掉了，活動的通知點了會到群組首頁的活動",
      "新的「挑地點」投票，每個選項旁邊可以直接開地圖；投票平手時，發起人可以擲骰子決定，大家看到同一個結果",
      "投票結束後可以「用這個結果開活動」，日期、地點先填好；開活動時日期或地點還沒定，也可以先讓大家投",
      "群組首頁右上角有通知鈴鐺了；「全部活動」和「全部投票」放在同一頁，上面切換"
    ],
    "ja": [
      "イベントがグループのホームに移りました。投票と同じ「イベントと投票」にまとまり、まだ返事していないイベントと投票がいちばん上に並びます",
      "ホームから直接イベントや投票を作成できます。誰かが参加・変更するとホームがすぐ更新されます。Splitbill からイベントの入口はなくなり、イベントの通知はグループのイベントページで開きます",
      "新しく「場所を決める」投票が使えます。選択肢の横から地図を開けます。同点のときは作成者がサイコロで決められ、全員に同じ結果が表示されます",
      "投票が終わったら「この結果でイベントを作る」で日にちや場所を入れた状態で作成できます。イベント作成時に日にちや場所が未定なら、先に投票もできます",
      "グループのホーム右上に通知ベルが付きました。「すべてのイベント」と「すべての投票」は同じページで切り替えられます"
    ],
    "en": [
      "Events moved to the group home: they sit with polls under “Events & polls”, with events you haven’t answered and polls you haven’t voted on first — tap Join to go straight to the event",
      "Start an event or a poll right from the home; it updates the moment someone joins or edits an event. Splitbill no longer has its own Events entry; event notifications open the group’s events page",
      "New “Pick a place” polls with a map button next to each option; when a poll ties, the person who started it can roll the dice and everyone sees the same result",
      "When a poll ends, “Make an event from this” fills in the date or place; while creating an event you can also put the date or place to a vote first",
      "The group home has a notification bell, and all events and all polls now share one page with tabs"
    ]
  },
  {
    version: "1021",
    date: "2026-12-12",
    "zh-Hant": [
      "群組投票：在群組首頁發起投票，可以從幾個選項裡挑，或在月曆上挑大家都有空的日子（點一下標可以、勉強、不行），會自動找出最多人可以的那幾天",
      "可以設成盲投（投完或截止才揭曉，不會跟風）或完全匿名；看得到誰還沒投，一鍵提醒他們；大家投完時結果會一條一條長出來揭曉"
    ],
    "ja": [
      "グループ投票：グループのホームから投票を作成できます。選択肢から選ぶ投票と、カレンダーで全員の空いている日を探す日程調整（タップで OK・微妙・NG）があり、いちばん都合のいい日を自動で見つけます",
      "ブラインド投票（全員の投票後か締切後に公開）や完全匿名も選べます。未投票の人がわかり、まとめてリマインドできます。全員が投票すると結果が1本ずつ伸びて発表されます"
    ],
    "en": [
      "Group polls: start a poll from the group home — pick from options, or find days everyone is free on a calendar (tap for yes, maybe, no), and the best days are found for you",
      "Polls can be blind (results show once everyone votes or it closes) or fully anonymous; you can see who hasn't voted and remind them in one tap, and the result grows in bar by bar when it's revealed"
    ]
  },
  {
    version: "1020",
    date: "2026-12-12",
    "zh-Hant": [
      "行程頁即時更新更順：別人改了某一天，只重畫那一天，畫面不會閃一下或跳回最上面，原本展開的交通也保持展開"
    ],
    "ja": [
      "旅程ページのリアルタイム更新がなめらかになりました。誰かがある日を変えると、その日だけを描き直すので、画面がちらついたり上に戻ったりせず、開いていた移動も開いたままです"
    ],
    "en": [
      "Live updates on trip pages are smoother: when someone changes a day, only that day is redrawn, so the page doesn't flash or jump, and moves you had open stay open"
    ]
  },
  {
    version: "1019",
    date: "2026-12-12",
    "zh-Hant": [
      "群組首頁即時更新：有人記帳、還款、新增或修改行程，金額和行程清單馬上跟著變（金額變了會閃一下）",
      "行程頁即時更新：有人改了行程，正在看的頁面會自動換成最新的內容，留在同一天、同一個位置，並告訴你是誰改的"
    ],
    "ja": [
      "グループのホームがリアルタイムで更新されます。誰かが記録・返済したり、旅程を追加・変更したりすると、金額と旅程の一覧がすぐに変わります（金額が変わると軽く光ります）",
      "旅程ページもリアルタイムで更新されます。誰かが旅程を変えると、見ているページが同じ日・同じ位置のまま最新の内容に切り替わり、誰が変えたかを表示します"
    ],
    "en": [
      "The group home updates live: when someone adds an expense, settles up, or adds or changes a trip, the amounts and the trip list change right away (amounts flash when they change)",
      "Trip pages update live: when someone changes the trip, the page you're reading switches to the new version on the same day and place, and says who changed it"
    ]
  },
  {
    version: "1018",
    date: "2026-12-12",
    "zh-Hant": [
      "修正：編輯行程時拖曳把手只能移動一格，現在可以一路拖到想要的位置（手機和電腦都可以）",
      "群組首頁在電腦上重新排版：正在玩或下一趟的大卡橫跨上方，下面左邊是行程、右邊是分帳和設定，兩邊對齊；語言和深淺色按鈕靠近內容",
      "行程名稱不再貼著左邊的小日曆；群組與帳號設定頁的標題置中"
    ],
    "ja": [
      "修正：旅程の編集でつまみをドラッグしても 1 つしか動かなかった問題を直し、好きな位置まで動かせるようにしました（スマホでもパソコンでも）",
      "パソコンでのグループのホームを並べ直しました。旅行中や次の旅行のカードを上に横長で表示し、その下の左に旅程、右に割り勘と設定をそろえて並べます。言語とダーク／ライトのボタンも内容のそばに置きました",
      "旅程名が左の小さなカレンダーにくっつかないようにしました。グループとアカウントの設定ページのタイトルを中央にそろえました"
    ],
    "en": [
      "Fixed: dragging an item's handle while editing a trip only moved it one place; now it goes wherever you drag it, on phones and computers",
      "On computers the group home is laid out again: the current or next trip spans the top, with trips on the left and bills and settings on the right, lined up; the language and dark/light buttons sit next to the content",
      "Trip names no longer touch the small calendar beside them, and the group and account settings title is centred"
    ]
  },
  {
    version: "1017",
    date: "2026-12-12",
    "zh-Hant": [
      "群組首頁的「記一筆」會先在背景準備好，按下去快速記帳馬上出現",
      "編輯行程時，分段改用同一個淡淡的顏色，不再一段一種深色",
      "編輯行程時，展開一筆後可以按「移到…」直接放到別的分段最後面，不用長距離拖曳；移錯了按「復原」"
    ],
    "ja": [
      "グループのホームの「記録する」はあらかじめ準備しておくので、押すとすぐにクイック記録が開きます",
      "旅程の編集画面では、区切りを同じ淡い 1 色で表示するようにしました",
      "旅程の編集で、項目を開いて「移到…」（移動）を押すと別の区切りの最後に移せます。長くドラッグする必要はありません。間違えたら「復原」で元に戻せます"
    ],
    "en": [
      "\"Add expense\" on the group home is prepared in the background, so quick entry opens at once",
      "When editing a trip, sections now share one soft colour instead of a strong colour each",
      "When editing a trip, open an item and tap \"移到…\" (Move to) to put it at the end of another section without a long drag; tap \"復原\" (Undo) if it went to the wrong place"
    ]
  },
  {
    version: "1016",
    date: "2026-12-12",
    "zh-Hant": [
      "群組首頁重新設計：正在玩或下一趟行程放大在最上面（旅途中會顯示第幾天，還沒出發會倒數天數），分帳金額直接看得到，行程列用小日曆標出出發日，電腦上分成左右兩欄",
      "群組首頁的「記一筆」直接打開快速記帳，不用先進 Splitbill；切換群組改成清楚的選單，也能從那裡建立或加入群組；設定合成一個「群組與帳號設定」",
      "Android App 改名為 Groups，打開先到群組首頁；登入畫面改叫「群組管理」",
      "旅遊行程頁的頂列多了「‹ 群組」，一按就回群組首頁；行程名稱置中，下面的倒數和匯率縮成一行",
      "行程頁的交通收成一行（從哪到哪、搭什麼、幾點、多少錢），點一下才展開每一段；沒寫時間的景點會顯示預計到達時間",
      "旅途中打開行程會直接到今天，標出「現在」的位置，下一段交通自動展開",
      "行程頁跟著你選的語言顯示中文、日文或英文，選單的工具列也能切換",
      "按「編輯」後整頁直接變成編輯模式，不再跳出視窗，每個分段和它底下的行程收在同一塊有顏色的底板；新增時先加分段，再從每一段底部的「加到這一段」加行程、交通或備註；點一筆行程就在卡片裡修改，交通分成「搭什麼、出發、到達、其他」幾塊比較好填，拖左邊的把手排順序，也能在兩筆之間插入；分段標題會依後面的交通給建議；「待辦清單」改名為「行李清單」",
      "深色／淺色模式在 Splitbill、群組首頁和旅遊行程都一樣，切一次全部跟著變",
      "在 App 裡頂部不會再被手機鏡頭擋住；換頁和卡片出現時多了柔和的動畫（系統設定減少動態時不會播）"
    ],
    "ja": [
      "グループのホームを作り直しました。旅行中や次の旅行を一番上に大きく表示し（旅行中は何日目か、出発前は残りの日数）、割り勘の金額もすぐ見えます。旅程の行には出発日の小さなカレンダーを表示し、パソコンでは左右 2 列になります",
      "グループのホームの「記録する」で、割り勘を開かずにその場でクイック記録できます。グループの切り替えは見やすいメニューになり、そこからグループの作成・参加もできます。設定は「グループとアカウントの設定」1 つにまとめました",
      "Android アプリの名前が Groups になり、開くとグループのホームが出ます。ログイン画面の名前は「グループ管理」になりました",
      "旅程ページの上のバーに「‹ グループ」を追加しました。押すとグループのホームに戻ります。旅程名は中央にそろえ、その下のカウントダウンと為替は 1 行にまとめました",
      "旅程ページの移動は 1 行にまとめました（どこからどこへ、乗り物、時刻、運賃）。押すと各区間が開きます。時刻のない予定には到着予定時刻を表示します",
      "旅行中に旅程を開くと今日のページになり、「現在」の位置を示して次の移動を開いておきます",
      "旅程ページは選んだ言語（中国語・日本語・英語）で表示され、メニューのツールでも切り替えられます",
      "「編集」を押すとページ全体がそのまま編集モードになり、別の画面は開きません。区切りの見出しとその下の予定は色付きの 1 つのまとまりで表示します。まず区切りを追加し、各区切りの下の「この区切りに追加」から予定・移動・メモを追加します。項目を押すとカードの中で編集でき、移動は「乗り物・出発・到着・その他」に分けて入力しやすくしました。左のつまみで並べ替え、項目の間にも追加できます。区切りの見出しは後に続く移動から提案します。「やることリスト」は「持ち物リスト」になりました",
      "ダーク／ライトモードは割り勘・グループのホーム・旅程で共通になり、一度切り替えるとすべてに反映されます",
      "アプリでは画面上部がカメラに隠れなくなりました。ページの切り替えやカードの表示にやわらかいアニメーションを付けました（端末で動きを減らす設定にしている場合は再生しません）"
    ],
    "en": [
      "A new look for the group home: the trip you're on or the next one sits large at the top (with the day you're on, or the days left), the split-bill amounts show right away, trips get a small calendar with the start date, and computers show two columns",
      "\"Add expense\" on the group home opens quick entry right there, without going into Splitbill; switching groups is now a clear menu where you can also create or join a group; settings are one \"Group & account settings\" row",
      "The Android app is now called Groups and opens on the group home; the sign-in screen is now called Groups",
      "Trip pages have \"‹ Group\" in the top bar to go back to the group home, and the trip name is centred with the countdown and exchange rate on one line under it",
      "On trip pages each move folds into one line (from, to, how, when, fare); tap it to see every leg. Stops without a time show when you should get there",
      "During the trip, a trip opens on today, marks where you are now and opens the next move",
      "Trip pages follow your language (Chinese, Japanese or English), and the menu's tools can switch it",
      "\"Edit\" now turns the whole page into the editor instead of opening a window, with each section and its items shown as one coloured block; add a section first, then add stops, moves or notes from the bottom of that section; tap an item to change it inside its card (moves are split into how, from, to and other), drag the handle to reorder, add an item between two others, and get a suggested section title from the moves after it. The to-do list is now the packing list",
      "Dark and light mode are shared by Splitbill, the group home and trips: switch once and everything follows",
      "In the app, the top of the screen is no longer hidden by the camera; pages and cards now come in with a soft animation (not when your device is set to reduce motion)"
    ]
  },
  {
    version: "1015",
    date: "2026-12-12",
    "zh-Hant": [
      "群組首頁有自己的登入頁了，在群組首頁或 Splitbill 登入都可以，用的是同一個帳號",
      "帳號設定（頭像、密碼、信箱、連結 Google／Discord）和群組設定（邀請成員、切換、建立、退出群組）搬到群組首頁；Splitbill 的設定頁只留分帳相關的設定",
      "群組首頁可以看到你在這個群組的分帳餘額，旅遊行程可以封存",
      "首頁打開更快"
    ],
    "ja": [
      "グループのホームに専用のログイン画面ができました。グループのホームでも Splitbill でも、同じアカウントでログインできます",
      "アカウント設定（アイコン、パスワード、メール、Google／Discord の連携）とグループ設定（メンバー招待、切り替え、作成、退出）はグループのホームに移りました。Splitbill の設定には割り勘の設定だけが残ります",
      "グループのホームでこのグループの残高が見られ、旅行をアーカイブできるようになりました",
      "ホームの表示が速くなりました"
    ],
    "en": [
      "The group home now has its own sign-in page; sign in there or in Splitbill with the same account",
      "Account settings (photo, password, email, linking Google/Discord) and group settings (inviting members, switching, creating or leaving groups) moved to the group home; Splitbill's settings keep only the bill-splitting ones",
      "The group home shows your balance in this group, and trips can be archived",
      "Home opens faster"
    ]
  },
  {
    version: "1013",
    date: "2026-12-09",
    "zh-Hant": [
      "隱私權政策和服務條款更新：拿掉已經停用的系統推播說明，補上天氣、活動、支出留言、派派照片、上傳內容的規則和查詢或刪除個人資料的方式",
      "銷毀帳號時會一併刪除你的派派照片",
      "介面整理：更新公告跳出來時派派會先安靜、關掉後再說；幣別頁有未讀通知時不再重複顯示自動記錄的固定支出；月初還沒記帳時不顯示「-100%」和空白日曆；首頁欠款天數標成「欠了幾天」",
      "修正派派照片有時在卡片上只顯示空圓的問題"
    ],
    "ja": [
      "プライバシーポリシーと利用規約を更新しました。停止したプッシュ通知の説明を削除し、天気、イベント、支出へのコメント、パイパイの写真、アップロードする内容のルール、個人データの開示や削除の方法を追加しました",
      "アカウントを削除すると、パイパイの写真も削除されるようになりました",
      "画面の整理：お知らせが開いている間はパイパイが静かにし、閉じてから話します。通貨ページで未読の通知があるときは自動記録の固定支出を重ねて表示しません。月初でまだ記録がないときは「-100%」と空のカレンダーを出しません。ホームの日数は「何日経過」と表示します",
      "パイパイの写真がカードで空の円になることがある問題を修正しました"
    ],
    "en": [
      "Updated privacy policy and terms: removed the retired system push notifications, and added weather, events, expense comments, pie photos, rules for content you upload, and how to see or delete your personal data",
      "Deleting your account now deletes your pie photos too",
      "Interface tidy-up: the pie stays quiet while the What's New dialog is open and speaks after it closes; the currency page no longer repeats auto-recorded fixed costs when you have unread notifications; early in the month with nothing recorded there's no \"-100%\" or empty calendar; the day count on home now reads as days owed",
      "Fixed pie photos sometimes showing as an empty circle on cards"
    ]
  },
  {
    version: "1012",
    date: "2026-12-09",
    "zh-Hant": [
      "派派照片改存在瀏覽器裡容量比較大的地方，放很多張也不會擠到記帳資料；原本的照片會自動搬過去",
      "派派的照片功能拆成另外一個檔案，只有設定頁和同步時才下載，其他頁面打開更快",
      "通知的即時更新只在刪到你自己的通知時才重新整理，不會因為別人刪通知一直重查"
    ],
    "ja": [
      "パイパイの写真をブラウザ内の容量が大きい場所に保存するようにしました。たくさん入れても家計簿のデータを圧迫しません。これまでの写真は自動で移します",
      "パイパイの写真機能を別のファイルに分け、設定ページと同期のときだけ読み込むので、ほかのページが速く開きます",
      "通知のリアルタイム更新は、自分の通知が削除されたときだけ再読み込みするようにしました"
    ],
    "en": [
      "Pie photos are now stored in a larger space in your browser, so many photos won't crowd out your expense data. Existing photos move over automatically",
      "The pie photo features now live in a separate file that only loads on the settings page or when syncing, so other pages open faster",
      "Live notification updates now only refresh when one of your own notifications is deleted, instead of every time anyone deletes one"
    ]
  },
  {
    version: "1011",
    date: "2026-12-09",
    "zh-Hant": [
      "派派照片改放在只有你自己讀得到的私人雲端空間，群組成員和其他人都看不到；之前上傳的照片下次打開時會自動搬過去",
      "隱私權政策補上派派照片和找臉、去背工具的說明"
    ],
    "ja": [
      "パイパイの写真を、あなただけが読める非公開のクラウド領域に保存するようにしました。グループのメンバーやほかの人には見えません。これまでの写真は次に開いたときに自動で移します",
      "プライバシーポリシーにパイパイの写真と、顔検出・背景削除ツールの説明を追加しました"
    ],
    "en": [
      "Pie photos are now kept in a private cloud space only you can read, so group members and anyone else can't see them. Photos you uploaded before move there automatically the next time you open the app",
      "The privacy policy now covers pie photos and the face-finding and background-removal tools"
    ]
  },
  {
    version: "1010",
    date: "2026-12-09",
    "zh-Hant": [
      "派派照片的去背現在卡通和寵物也可以：把要留的部分放在圓框正中間就好（第一次要下載約 6 MB）；人像還是只留頭",
      "去背失敗時派派會告訴你，並先用一般照片存起來"
    ],
    "ja": [
      "パイパイの写真の背景削除が、イラストやペットにも使えるようになりました。残したい部分を円の真ん中に置くだけです（初回は約 6 MB ダウンロード）。人物は今まで通り頭だけ残します",
      "背景を消せなかったときはパイパイが知らせ、通常の写真で保存します"
    ],
    "en": [
      "Background removal for pie photos now works on cartoons and pets too: just put what you want to keep in the middle of the circle (the first time downloads about 6 MB). People still keep only the head",
      "If the background can't be removed, the pie tells you and saves the regular photo"
    ]
  },
  {
    version: "1009",
    date: "2026-12-09",
    "zh-Hant": [
      "派派照片的配件位置可以每張照片各自調：在「調整配件位置」選要調哪一張，沒放照片的表情跟著微笑那張",
      "上傳已經去背的圖（例如貼圖）也會進裁切視窗，可以把整張縮小放進圓框"
    ],
    "ja": [
      "パイパイの写真の小物の位置を写真ごとに調整できるようになりました。「小物の位置を調整」で写真を選べます。写真がない表情はにっこりの写真に合わせます",
      "背景を消した画像（スタンプなど）も切り抜き画面が開き、全体を縮めて円に収められます"
    ],
    "en": [
      "Item position on pie photos can now be set per photo: pick which photo under \"Adjust item position\". Faces without a photo follow the smile photo",
      "Pictures that are already cut out (like stickers) now open the crop screen too, and can be shrunk to fit the circle"
    ]
  },
  {
    version: "1008",
    date: "2026-12-09",
    "zh-Hant": [
      "派派可以換成你自己的照片了：設定 → 通知 → 「派派的樣子」切到「我的照片」，放一張微笑的照片就能用；想要的話其他表情也能各放一張，派派會照語氣換，沒放的就用微笑那張加表情符號；衣櫃的衣服、天氣和節日配件照片也照戴，位置、大小和角度都可以自己調；登入後照片會跟著帳號同步到其他裝置",
      "選好照片後會自動找臉、對準頭部，再讓你拖曳、縮放微調，也可以勾「去背，只留頭」把背景拿掉；找臉在手機上進行，不會把照片傳給別人分析"
    ],
    "ja": [
      "パイパイを自分の写真にできるようになりました：設定 → 通知 →「パイパイの見た目」で「自分の写真」に切り替えると、にっこりの写真を1枚設定するだけで使えます。ほかの表情にも設定すると口調に合わせて切り替わり、写真がない表情はにっこりの写真に絵文字をつけます。クローゼットの服や天気・祝日の小物も写真に身につけ、位置・大きさ・角度を調整できます。ログイン中は写真がアカウントで他の端末にも同期されます",
      "写真を選ぶと自動で顔を見つけて頭の部分に合わせ、ドラッグや拡大縮小で微調整できます。「背景を消して頭だけ残す」をオンにすると背景も消せます。顔の検出は端末上で行い、写真を外部で解析することはありません"
    ],
    "en": [
      "The pie can now wear your own photos: switch Settings → Notifications → \"Pie look\" to \"My photos\" and add a smiling photo. You can also add photos for other faces and the pie switches to match its tone; faces without one use the smile photo with an emoji. Wardrobe outfits and weather or holiday items show on your photos too, and you can drag to adjust their position, size and angle. When signed in, your photos sync to your other devices",
      "After you pick a photo, it finds the face and centers on the head, then lets you drag and zoom to fine-tune. Tick \"Remove background, keep only the head\" to cut out the background. Face finding runs on your phone, so no outside service analyzes your photo"
    ]
  },
  {
    version: "1007",
    date: "2026-12-06",
    "zh-Hant": [
      "幣別頁的花費類別多了兩張圖：「什麼時候花錢」看星期幾、哪個時段花最多；「誰常跟誰一起分帳」用線的粗細看誰最常一起分",
      "紀錄分頁上方的長條圖可以切成「整年每天」，一格一天、顏色越深花越多，點格子就跳到那天",
      "固定收支頁多了「接下來 12 個月你要付的」，年繳、週繳的費用會讓哪幾個月特別重一眼就看得到",
      "AI 拆單的帳單明細會畫出每個品項誰點的、每個人吃了多少；之前明細讀不到 AI 收據的品項，現在修好了",
      "編輯 AI 拆單的帳，現在一定會打開拆單看板，品項和誰認領都會帶回來",
      "首頁的「固定收支」「活動」按鈕移到今日待辦正下方，一打開就找得到"
    ],
    "ja": [
      "通貨ページのカテゴリに 2 つのグラフを追加：「いつ使ったか」で曜日と時間帯ごとの支出を、「誰と誰がよく一緒に割り勘」で線の太さから一緒に割り勘する頻度を確認できます",
      "履歴タブ上部のグラフを「1年の毎日」に切り替え可能。1マス1日、濃いほど多く使った日で、マスを押すとその日へ移動します",
      "固定費ページに「今後12か月のあなたの支払い」を追加。年払い・週払いで重くなる月がひと目でわかります",
      "AI 割り勘の支出詳細に、品目ごとに誰が頼んだか・各自いくら分かを表示。これまで詳細で AI レシートの品目が読み込めなかった不具合も直しました",
      "AI 割り勘の支出を編集すると、必ず割り勘画面が開き、品目と担当者が復元されます",
      "ホームの「固定費」「イベント」ボタンを「今日のやること」のすぐ下に移動しました"
    ],
    "en": [
      "Two new charts under spending by category: \"When you spend\" shows which weekday and time of day cost the most, and \"Who splits with whom\" uses line thickness to show who shares bills most often",
      "The chart at the top of History can switch to \"Every day\": one square per day, darker means more spent, and tapping a square jumps to that day",
      "Fixed costs now show what you'll pay over the next 12 months, so months made heavier by yearly or weekly charges stand out",
      "AI receipt details now show who ordered each item and how much each person had. Details also failed to read AI receipt items before; that's fixed",
      "Editing an AI receipt expense now always opens the receipt editor with items and claims restored",
      "The Fixed costs and Events buttons on the home screen now sit right under To do today"
    ]
  },
  {
    version: "1005",
    date: "2026-12-06",
    "zh-Hant": [
      "帳單明細的「複製精簡版／完整版」：沒有備註也能用；完整版會寫出每人怎麼算的、最後再列誰要還誰多少，貼到群組大家一看就懂",
      "首頁快速記帳用計算機打的金額，算式現在也會存下來，明細裡看得到",
      "電腦版在支出、還款、紀錄分頁時，「我的款項」會跟下面的表單對齊置中",
      "首頁重新排過：帳務狀態排到最前面；年度回顧、固定收支、活動移到後面；這個月的日曆和類別、全組每個人的淨額在手機上預設收起來，點一下展開（會記住你的選擇）",
      "手機的幣別頁總表先顯示債務關係表，趨勢圖放在後面；下載 App 的提示不會再蓋住頁面最下面的內容"
    ],
    "ja": [
      "支出詳細の「簡易版／詳細版をコピー」：メモがなくても使えます。詳細版には各自の内訳と、誰が誰にいくら返すかが入ります",
      "ホームのクイック入力で電卓を使った金額も、式が保存され詳細に表示されます",
      "PC 版の支出・返済・履歴タブで、「自分の残高」が下のフォームと揃って中央に表示されます",
      "ホームを並べ替え：収支の状況を一番上に。年間まとめ・固定費・イベントは後ろへ。今月のカレンダーとカテゴリ、グループ全員の収支はスマホでは折りたたみ、タップで開きます（選択は記憶されます）",
      "スマホの通貨ページでは貸し借り表を先に、推移グラフを後に表示。アプリのダウンロード案内がページ下部を隠さなくなりました"
    ],
    "en": [
      "Copy short / full text in expense details now works without a note, and the full text shows how each share adds up plus who pays back whom",
      "Calculator formulas entered in quick add on the home screen are now saved and shown in the details",
      "On desktop, your balance card lines up with the form on the Expense, Repay and History tabs",
      "The home screen is reordered: your balances come first, while the year recap, fixed costs and events move further down. On phones, this month's calendar and categories and everyone's net in the group start folded; tap to open (your choice is remembered)",
      "On phones, the currency page summary shows the debt table first and the trend chart after it, and the app download banner no longer covers the bottom of the page"
    ]
  },
  {
    version: "1004",
    date: "2026-12-06",
    "zh-Hant": [
      "帳單明細更好讀：上面先寫「共同項目 ÷ 幾人 = 每人多少」，下面每個人只列自己不一樣的部分（個人項目、服務費／稅），名字下方的細條是每人份額的比例",
      "用計算機打的算式會顯示在明細裡；個人項目、加了服務費／稅的自訂金額，算式現在也會存下來，編輯時一起帶回",
      "首頁快速記帳也能選「服務費／稅／都有」，金額欄會跟著改成小計或未稅金額"
    ],
    "ja": [
      "支出の詳細が読みやすく：最初に「共通の項目 ÷ 人数 = 1人あたり」を表示し、各自の行には個人の項目や税・サービス料など違う部分だけを表示。名前の下の細い棒は負担の比率です",
      "電卓で入力した式が詳細に表示されます。個人の項目や、税・サービス料ありの個別金額の式も保存され、編集時に復元されます",
      "ホームのクイック入力でも「サービス料／税／両方」を選べ、金額欄が小計や税抜き金額に変わります"
    ],
    "en": [
      "Expense details are easier to read: the shared part comes first (shared items ÷ people = each), then each row lists only what differs, like own items or service fee / tax, with a thin bar for each person's share",
      "Calculator formulas now appear in the details, and formulas for own items and for custom amounts with service fee or tax are saved and restored when editing",
      "Quick add on the home screen also lets you pick Service fee, Tax or Both, and the amount label changes to Subtotal or Pre-tax amount"
    ]
  },
  {
    version: "1003",
    date: "2026-12-06",
    "zh-Hant": [
      "記帳時選了「有，要另外加」服務費或稅，上面的金額欄會改成「小計」或「未稅金額」，提醒你填還沒加的數字；選了卻沒填金額也會提醒"
    ],
    "ja": [
      "サービス料・税を「あり」にすると、上の金額欄が「小計」や「税抜き金額」に変わり、加算前の金額を入れればいいとわかります。金額を入れ忘れたときも知らせます"
    ],
    "en": [
      "When you choose to add a service fee or tax, the amount field above now says Subtotal or Pre-tax amount so you know to enter the amount before it is added, and you are reminded if the fee amount is missing"
    ]
  },
  {
    version: "1002",
    date: "2026-12-06",
    "zh-Hant": [
      "首頁「最近半年」點某個月，下面整張就換成那個月的花費、日曆和類別",
      "對帳單上方多了一條累計欠款走勢，看得出什麼時候結清、之後越欠越多",
      "幣別頁的花費類別改成長條，細線是前一段同樣長度的期間，比之前多還少一眼就知道",
      "固定收支：多了「你每月固定負擔由哪些組成」，「接下來 30 天」上方有時間軸，點一下跳到那天",
      "幣別頁的「債務趨勢」改成一條淨額線：往上是別人欠你、往下是你欠別人，看得出這段期間怎麼變",
      "記一筆時多了分攤預覽：每個人分多少畫成一條比例條，也會告訴你記完這筆會多被欠還是多欠",
      "首頁派派要唸的那筆，直接在「誰欠誰」那一列標出來，不再另外佔一行",
      "紀錄頁上方多了每日長條（範圍長就每週／每月一條），跟著搜尋和篩選變，點一下跳到那天；每一筆改成頭像列，外框是付錢的人，右邊直接寫「你墊／你欠多少」",
      "還款：填好誰還誰、多少，下面直接畫出兩個人還完之後還欠或該收多少，還多了也會提醒；還款紀錄也有每日長條和「你收到／你付出」",
      "帳單明細重新整理：最上面是總額和你墊或你欠多少；下面依序是每個人預付多少、份額多少（算式拆成一塊塊標籤）、誰要還誰的箭頭，AI 收據會列出每個品項是誰點的",
      "記帳時的稅／服務費可以選「服務費／稅／都有」，明細就不會把稅寫成服務費",
      "類別分頁多了「星期幾花的」",
      "節日主題的配色現在整個 App 都會跟著換（按鈕、選中狀態、首頁圖表、年度回顧入口等）"
    ],
    "ja": [
      "ホームの「この半年」で月をタップすると、その月の支出・カレンダー・カテゴリに切り替わります",
      "明細書の上に累計残高の推移グラフを追加。いつ精算して、その後どれだけ増えたかがわかります",
      "通貨ページのカテゴリ別支出を棒グラフに。細い線は直前の同じ長さの期間で、増減がひと目でわかります",
      "固定費：毎月の負担の内訳を表示。「この先 30 日」の上にタイムラインを追加し、タップでその日に移動します",
      "通貨ページの「残高推移」を純残高の折れ線に。上は貸し、下は借りで、この期間の変化がわかります",
      "支出入力に割り勘プレビューを追加。各自の負担を比率バーで表示し、記録後に貸し借りがどう変わるかも表示します",
      "ホームでパイパイが催促中の相手は、一覧のその行に印が付くようになり、別の行を使わなくなりました",
      "履歴ページの上に日別の棒グラフを追加（期間が長いと週・月ごと）。検索や絞り込みに連動し、タップでその日へ。各行はアイコン表示になり、枠が支払った人、右側に「立替／借り」の金額を表示します",
      "返済：誰から誰へ・金額を入れると、返済後に二人の貸し借りがどうなるかをグラフで表示。払いすぎも警告します。返済履歴にも日別の棒グラフと「受け取り／支払い」を追加",
      "支出の詳細を整理：上に合計とあなたの立替／借り。その下に各自の支払い・負担（計算式はタグで表示）、誰が誰に返すかの矢印、AI レシートは品目ごとに誰が頼んだかを表示します",
      "税・サービス料を入力するとき「サービス料／税／両方」を選べるようになり、税をサービス料と表示しなくなりました",
      "カテゴリタブに「曜日別」を追加",
      "季節のテーマカラーがアプリ全体（ボタン、選択状態、ホームのグラフ、年間まとめの入口など）に反映されるようになりました"
    ],
    "en": [
      "On the home screen, tap a month in \"Last six months\" to see that month's spending, calendar and categories",
      "Statements now open with a running-balance chart, so you can see when you last settled and how it has grown since",
      "Spending by category on the currency page is now a bar chart, with a thin line for the previous period of the same length",
      "Fixed costs: see what makes up your monthly share, plus a timeline above \"Next 30 days\" — tap a dot to jump to that day",
      "The debt trend on the currency page is now a single net-balance line: above zero others owe you, below zero you owe",
      "Adding an expense now shows a split preview bar with everyone's share, plus how this expense changes what you owe or are owed",
      "On the home screen, the person Pie is nagging you about is now marked right in the who-owes-who list instead of taking a separate line",
      "History now opens with a bar per day (or week/month for long ranges) that follows your search and filters — tap one to jump there. Each row shows avatars (ring = who paid) and what it means for you: fronted or owed",
      "Repayments: enter who pays whom and how much to see where both people stand afterwards, with a warning if it is too much. Repayment history also gets the daily bars and \"You got / You paid\"",
      "Expense details are reorganised: the total and what you fronted or owe come first, then who paid and who shares (formulas shown as small tags), arrows for who pays whom, and for AI receipts who ordered each item",
      "When adding tax or a service charge you can now pick Service charge, Tax or Both, so tax is no longer labelled as a service charge",
      "The category tab adds a day-of-week view",
      "Holiday color themes now apply across the whole app, including buttons, selected states, home charts and the year-recap card"
    ]
  },
  {
    version: "1001",
    date: "2026-12-06",
    "zh-Hant": [
      "首頁改版：最上面一眼看出你跟大家的帳——淨欠多少、誰欠你、你欠誰、欠了幾天，用長條排好，點一列就能直接還款或提醒",
      "新增「這個月」：群組花了多少、你分攤多少、跟上個月同期比、最近半年的趨勢，還有每天的花費日曆和每一類比上個月多還少",
    ],
    "ja": [
      "ホームを刷新：みんなとの貸し借りがひと目でわかります。差し引きの金額、誰に貸して誰に借りているか、何日たったかを棒グラフで並べて表示。行をタップするとそのまま返済や催促ができます",
      "「今月」を追加：グループの支出、あなたの負担、先月同時期との比較、この半年の推移、日ごとの支出カレンダー、カテゴリごとの先月比",
    ],
    "en": [
      "A new home screen: see where you stand with everyone at a glance — your overall balance, who owes you, who you owe and for how long, laid out as bars. Tap a row to pay or send a reminder",
      "New \"This month\" card: group spending, your share, how it compares with the same point last month, the last six months, a daily spending calendar and how each category compares with last month",
    ]
  },
  {
    version: "997",
    date: "2026-11-27",
    "zh-Hant": [
      "加到主畫面的 App 圖示右上角會顯示未讀通知數；不會跳通知，只更新圖示上的數字，看完就消失（Android 的 Chrome 和電腦版支援）"
    ],
    "ja": [
      "ホーム画面に追加したアプリのアイコンに、未読通知の数が表示されます。通知は出さず、アイコンの数字だけが変わり、読むと消えます（Android の Chrome とパソコンで対応）"
    ],
    "en": [
      "The app icon on your home screen now shows how many notifications you have not read. Nothing pops up; only the number on the icon changes, and it clears once you read them (Chrome on Android and desktop)"
    ]
  },
  {
    version: "996",
    date: "2026-11-15",
    "zh-Hant": [
      "還沒註冊的朋友可以先加進群組一起記帳：設定 › 群組 ›「還沒註冊的成員」輸入名字就好",
      "朋友之後註冊、用邀請碼加入時，第一個畫面會問「你是誰？」，選了之後經建群人同意，之前的帳就全部算到他身上；72 小時內認錯了可以取消",
      "沒有欠款的未註冊成員，群組裡任何人都可以刪除"
    ],
    "ja": [
      "まだ登録していない友だちも先にグループに追加して記録できます。設定 › グループ ›「まだ登録していないメンバー」で名前を入れるだけ",
      "友だちがあとで登録して招待コードで参加すると、最初に「あなたはどなた？」と聞かれます。選んでグループの作成者が承認すると、それまでの記録が引き継がれます。間違えても 72 時間以内なら取り消せます",
      "精算済みの未登録メンバーは、グループの誰でも削除できます"
    ],
    "en": [
      "Add friends who have not signed up yet and split with them right away: Settings › Group › Members not signed up yet",
      "When they sign up and join with the invite code, the first screen asks which one they are. Once the group creator approves, everything recorded for them becomes theirs, and a wrong claim can be undone within 72 hours",
      "Anyone in the group can remove an unregistered member who is all settled"
    ]
  },
  {
    version: "995",
    date: "2026-11-15",
    "zh-Hant": [
      "派派有衣櫃了：看過越多表情，解鎖越多衣服（蝴蝶結、墨鏡、圍巾、貝雷帽、皇冠），在設定的派派圖鑑裡換",
      "派派會看天氣：下雨撐傘、太熱流汗、很冷戴毛帽，還會提醒你帶傘",
      "年度回顧多了「最常記帳的時段」、「跟誰一起花最多」，最後還有派派頒給你的年度稱號，分享圖上也看得到"
    ],
    "ja": [
      "パイパイにクローゼットができました。表情を見るほど服が増えます（リボン、サングラス、マフラー、ベレー帽、王冠）。設定のパイパイ図鑑で着替えられます",
      "パイパイが天気に合わせて変わります。雨なら傘、暑いと汗、寒いとニット帽。傘のリマインドも",
      "年間まとめに「いちばん記録している時間」「いちばん一緒にお金を使った人」と、パイパイからの今年の称号を追加。共有画像にも入ります"
    ],
    "en": [
      "Pie has a wardrobe: see more of her faces to unlock outfits (bow, shades, scarf, beret, crown). Change them in the Pie collection in Settings",
      "Pie follows the weather: an umbrella when it rains, sweat when it is hot, a beanie when it is cold, plus a reminder to bring an umbrella",
      "Your year recap now shows when you log the most, who you spent the most with, and an award from Pie, which also appears on the share image"
    ]
  },
  {
    version: "994",
    date: "2026-11-15",
    "zh-Hant": [
      "首頁開得更快：欠款金額先出來，不用等全部的帳讀完；少查一次資料",
      "年度回顧分享圖上的派派墊了一個淺色圓底，在深色背景上看得更清楚"
    ],
    "ja": [
      "ホームの表示が速くなりました。すべての記録を読み込む前に残高を先に表示します",
      "年間まとめの共有画像で、パイパイの後ろに明るい丸を敷いて見やすくしました"
    ],
    "en": [
      "Home opens faster: your balances show before all expenses finish loading, with one fewer request",
      "Pie on the year recap share image now sits on a light circle so she stands out on the dark background"
    ]
  },
  {
    version: "993",
    date: "2026-11-14",
    "zh-Hant": [
      "派派常駐在標題旁：沒事時打瞌睡、眨眼，點她會說一句話；連點、往下拖都有反應",
      "派派會看時機冒泡泡：打招呼、有人還你錢、活動前一天和結束後、固定支出快到、月初、節日（還會戴配件）",
      "欠款提醒看過後縮成一行，不再整個消失；往來明細裡對方欠你時派派也會幫你說話",
      "記帳成功會說這個月第幾筆，大筆支出會嚇一跳；空白頁、全部結清、年度回顧都有派派",
      "設定頁新增「派派圖鑑」，收集你看過的表情",
      "幣別頁也會冒泡泡；年度回顧的分享圖有派派；首頁「今天」改名「今日待辦」；更新公告只顯示最新一版"
    ],
    "ja": [
      "パイパイがタイトルの横に常駐。ふだんは居眠りやまばたき、タップでひとこと。連打や下に引っぱるのにも反応します",
      "あいさつ、返済が届いたとき、イベントの前日と終了後、固定費の前日、月初、祝日（小物つき）に吹き出しで知らせます",
      "返済のリマインドは一度見たら 1 行に縮み、消えなくなりました。相手があなたに借りているときも明細でひとこと",
      "記録すると今月何件目かを教えてくれて、大きな支出にはびっくり。空の画面、全部精算済み、年間まとめにも登場",
      "設定に「パイパイ図鑑」を追加。見た表情を集められます",
      "通貨ページでも吹き出しが出ます。年間まとめの共有画像にパイパイが登場。ホームの「今日」は「今日のやること」に。お知らせは最新版だけ表示します"
    ],
    "en": [
      "Pie now lives next to the title: dozing and blinking when idle, with a line when you tap. Try tapping fast or pulling her down",
      "Pie pops up a bubble at the right moments: greetings, repayments to you, the day before and after events, upcoming recurring bills, the start of the month, and holidays (with a hat)",
      "The debt reminder shrinks to one line after you have seen it instead of disappearing. Pie also speaks up when someone owes you",
      "After logging, Pie tells you which number it is this month and reacts to big spends. She also shows up on empty pages, when all is settled, and in your year recap",
      "New Pie collection in Settings to collect the faces you have seen",
      "Pie also speaks up on currency pages and appears on the year recap share image. Today on Home is now To do today, and update notes show only the latest version"
    ]
  },
  {
    version: "989",
    date: "2026-11-12",
    "zh-Hant": [
      "紀錄的搜尋也會找留言，搜到的那則會列在支出下面",
      "快速篩選多了「有疑問」，只看還沒解決疑問的支出；有疑問的留言標記會變成黃色",
      "對帳單可以下載成 PDF 或圖片"
    ],
    "ja": [
      "履歴の検索でコメントも探せます。見つかったコメントは支出の下に表示",
      "クイックフィルターに「質問あり」を追加。未解決の質問がある支出だけ表示します",
      "明細書を PDF または画像でダウンロードできます"
    ],
    "en": [
      "Search in History now covers comments, and shows the matching one under the expense",
      "New Has questions quick filter shows only expenses with an open question",
      "Download a statement as a PDF or an image"
    ]
  },
  {
    version: "988",
    date: "2026-11-12",
    "zh-Hant": [
      "每一筆支出都可以留言，有疑問直接在那筆底下問，相關的人會收到通知",
      "別人替你記的還款，你可以按「收到了」或「還沒收到」，記的人會知道",
      "兩人往來明細多了「對帳單」，可以複製文字或分享圖片給對方核對"
    ],
    "ja": [
      "支出ごとにコメントできるようになりました。関係する人に通知が届きます",
      "ほかの人が記録したあなたへの返済に「受け取った／まだ届いていない」で返事できます",
      "2 人のやり取りの画面に「明細書」を追加。テキストや画像で相手と確認できます"
    ],
    "en": [
      "Comment on any expense. Everyone involved gets notified",
      "When someone records a repayment to you, tap Got it or Not yet so they know",
      "A Statement button on the two-person history lets you copy or share it to check together"
    ]
  },
  {
    version: "987",
    date: "2026-11-12",
    "zh-Hant": [
      "還了一部分，派派也會鼓勵你，還會顯示已經還了多少",
      "連續一段時間沒有拖欠，標題旁會出現「零欠款第 N 天」",
      "同時欠好幾個人時，派派卡片下方可以一筆一筆看",
      "別人欠你的，派派會顯示已經幫你催了幾次；錢回來時也會告訴你",
      "臺幣、日幣的金額不再顯示小數"
    ],
    "ja": [
      "一部だけ返しても、パイパイが褒めてくれます。返した金額も表示",
      "しばらく返済の遅れがないと、タイトル横に「借りなし N 日目」",
      "複数の人に借りがあるときは、パイパイのカードから 1 件ずつ確認できます",
      "相手の借りについては、これまで何回催促したかを表示。返ってきたら教えてくれます",
      "台湾ドル・円の金額は小数を表示しなくなりました"
    ],
    "en": [
      "Pay part of a debt and Pie cheers you on, showing how much you've paid",
      "Go a while without overdue debts and “Day N debt-free” appears next to the title",
      "Owe several people? Step through them one by one from Pie's card",
      "For money owed to you, Pie shows how many times it has nudged them, and tells you when it comes back",
      "TWD and JPY amounts no longer show decimals"
    ]
  },
  {
    version: "984",
    date: "2026-11-11",
    "zh-Hant": [
      "兩人的往來紀錄一次只先顯示最近 10 筆，想看更早的再按「顯示更早的紀錄」，不用一直往下滑"
    ],
    "ja": [
      "2 人の取引履歴は最新 10 件だけを先に表示。それより前は「さらに前を表示」で開けるので、長くスクロールしなくて済みます"
    ],
    "en": [
      "The history between two people now shows the latest 10 entries first; tap “Show earlier” for more instead of scrolling forever"
    ]
  },
  {
    version: "982",
    date: "2026-11-11",
    "zh-Hant": [
      "App 開著時有新通知，會從上方滑出提示，點一下直接打開那一筆",
      "首頁的未讀提示直接顯示最新那則的內容",
      "點還款、活動的通知會直接打開那筆還款或那場活動",
      "通知清單依今天、昨天、這週分段，可以載入更多，也可以一次全部刪除；打開清單鈴鐺紅點就會清掉"
    ],
    "ja": [
      "アプリを開いているときに新しい通知が来ると上からお知らせが出て、タップでその記録を開けます",
      "ホームの未読のお知らせに最新の通知の内容を表示",
      "返済やイベントの通知をタップすると、その返済やイベントが直接開きます",
      "通知一覧を今日・昨日・今週で区切り、さらに読み込み・すべて削除に対応。一覧を開くとベルの赤い点が消えます"
    ],
    "en": [
      "When a new notification arrives while the app is open, a banner slides in from the top; tap it to open that entry",
      "The unread banner on Home now shows the latest notification itself",
      "Tapping a repayment or event notification opens that repayment or event",
      "The notification list is grouped into Today, Yesterday and This week, can load more, and has Delete all; opening it clears the red dot on the bell"
    ]
  },
  {
    version: "981",
    date: "2026-11-11",
    "zh-Hant": [
      "通知改成只在 App 裡顯示：看右上角鈴鐺的紅點和首頁的「未讀通知」，不再跳手機或電腦的系統通知，也不用再設定通知權限"
    ],
    "ja": [
      "通知はアプリ内だけに：右上のベルの赤い点とホームの「未読通知」で確認できます。スマホやパソコンのシステム通知は出なくなり、通知の許可設定も不要です"
    ],
    "en": [
      "Notifications now live inside the app: check the red dot on the bell and the unread banner on Home. No more phone or desktop system notifications, and no permission to set up"
    ]
  },
  {
    version: "980",
    date: "2026-11-11",
    "zh-Hant": [
      "打開 App 直接進首頁，不會再先閃過登入頁",
      "登入頁新增「記住我」：勾選的話 90 天內不用重新登入；在別人的電腦上可以取消勾選，關掉瀏覽器就自動登出"
    ],
    "ja": [
      "アプリを開くとすぐホームが表示され、ログイン画面が一瞬出ることはなくなりました",
      "ログイン画面に「ログイン状態を保持」を追加：オンなら 90 日間ログイン不要。他人のパソコンではオフにすると、ブラウザを閉じたときに自動でログアウトします"
    ],
    "en": [
      "Opening the app now takes you straight to Home, without flashing the sign-in page first",
      "New “Keep me signed in” on the sign-in page: stay signed in for 90 days, or untick it on a shared computer to be signed out when the browser closes"
    ]
  },
  {
    version: "979",
    date: "2026-11-11",
    "zh-Hant": [
      "首頁整理過：未讀通知在最上面，今天的待辦和「一年前的今天」合成一張「今天」卡",
      "派派搬進「我的款項」卡片裡，不再另外佔一張",
      "幣別頁的未讀通知和自動記錄提醒只在「總表」出現，記帳、還款時表單一進來就看得到；電腦版餘額和提醒左右並排"
    ],
    "ja": [
      "ホームを整理：未読通知を一番上に、今日の予定と「1 年前の今日」を「今日」カード 1 枚にまとめました",
      "パイパイは「自分の残高」カードの中に移動し、別のカードを使わなくなりました",
      "通貨ページの未読通知と自動記録のお知らせは「総表」だけに表示。記録・返済のフォームがすぐ見えます。PC では残高とお知らせを左右に並べました"
    ],
    "en": [
      "A tidier Home: unread notifications sit at the top, and today's to-dos and “On this day” now share one Today card",
      "Pie moved into the My Balance card instead of taking up a card of its own",
      "On a currency page, unread notifications and auto-recorded notices show only on Overview, so the expense and repayment forms are right there; on desktop your balance and notices sit side by side"
    ]
  },
  {
    version: "977",
    date: "2026-11-11",
    "zh-Hant": [
      "設定頁重新設計：最上面是你的頭像卡，每一區是一張清單，每個項目有自己顏色的圖示，右邊直接看到目前的值",
      "開關都改成同一種滑動開關（通知、深色模式也是）；要開下一層的項目整列都能點",
      "名稱、信箱、暱稱點一下才展開來改，改了才會出現「儲存」，按 Enter 也能存；說明只在需要時出現",
      "退出群組、銷毀帳號這類操作集中在每一頁最底下"
    ],
    "ja": [
      "設定画面を刷新：一番上にプロフィールカード、区分ごとにリスト表示。項目ごとに色付きアイコン、右に現在の値",
      "オン／オフはすべて同じスイッチに（通知・ダークモードも）。次の画面を開く項目は行全体をタップできます",
      "名前・メール・ニックネームはタップすると編集欄が開き、変更したときだけ「保存」が表示されます（Enter でも保存）。説明は必要なときだけ表示",
      "グループ退出やアカウント削除などは各タブの一番下にまとめました"
    ],
    "en": [
      "Redesigned Settings: your profile card sits on top, each section is a list, every item has its own colored icon, and current values show on the right",
      "Every on/off option now uses the same switch (notifications and dark mode too), and rows that open something are tappable end to end",
      "Tap your username, email or nickname to edit it; Save appears only once you change something, and Enter saves too. Hints show up only when they're needed",
      "Leaving a group, deleting your account and similar actions now sit at the bottom of each tab"
    ]
  },
  {
    version: "976",
    date: "2026-11-11",
    "zh-Hant": [
      "派派一天只完整出現一次，其他時候會變成標題旁的 logo，點一下就能聽它唸",
      "還清欠款時，派派會出來開心一下",
      "記帳時如果還欠別人錢，派派可能會在成功畫面吐槽你（一天最多一次）",
      "設定 → 偏好設定可以把派派調成「溫和」或「關閉」"
    ],
    "ja": [
      "パイパイが全面に出てくるのは 1 日 1 回だけ。それ以外はタイトル横のロゴになり、タップすると話しかけてきます",
      "完済するとパイパイが喜びます",
      "まだ返していないお金があるのに記録すると、完了画面でツッコまれることがあります（1 日 1 回まで）",
      "設定 → 環境設定でパイパイを「やさしめ」や「オフ」にできます"
    ],
    "en": [
      "Pie now shows up in full only once a day; the rest of the time it lives in the logo next to the page title, tap to hear it out",
      "Pay off a debt and Pie celebrates with you",
      "If you still owe someone, Pie may roast you on the saved screen when you log an expense (once a day at most)",
      "In Settings → Preferences you can set Pie to Gentle or turn it off"
    ]
  },
  {
    version: "975",
    date: "2026-11-11",
    "zh-Hant": [
      "派派有 12 種表情了，每句台詞配自己的表情",
      "台詞更兇、情勒句更多，每天換一句",
      "派派看「欠多少」加上「欠多久」決定有多兇：小錢拖很久才出現，大錢很快就翻臉（NT$1,000 大約兩週出現、90 天裂開）"
    ],
    "ja": [
      "パイパイの表情が 12 種類に。セリフごとに顔が変わります",
      "セリフがより辛口に、泣き落としも増えました。毎日入れ替わります",
      "「いくら」と「何日」の両方で怒り具合が決まります。少額はなかなか出てこず、大きな額はすぐ本気に（NT$1,000 なら約 2 週間で登場、90 日で割れます）"
    ],
    "en": [
      "Pie now has 12 expressions, and each line comes with its own face",
      "Sharper lines and more guilt trips, rotating daily",
      "How fierce Pie gets now depends on both how much and how long: small change takes ages, big amounts escalate fast (NT$1,000 shows up after about two weeks and cracks at 90 days)"
    ]
  },
  {
    version: "974",
    date: "2026-11-11",
    "zh-Hant": [
      "新角色「派派」登場：欠人錢超過一週沒還，它就會出來提醒你；拖越久越戲精，60 天會直接裂開",
      "按「現在去還」直接跳到記錄還款；按「明天再說」，它隔天會記得",
      "別人欠你太久，派派也會問要不要幫你催"
    ],
    "ja": [
      "新キャラ「パイパイ」登場：1 週間以上返していないお金があると声をかけてきます。放っておくほど大げさになり、60 日で割れます",
      "「今すぐ返す」で返済の記録へ直行。「また明日」と言うと、翌日ちゃんと覚えています",
      "相手の返済が長く止まっているときは、代わりに催促するか聞いてくれます"
    ],
    "en": [
      "Meet Pie: if you've owed someone for over a week, Pie shows up to remind you, getting more dramatic the longer it waits, and literally cracks at 60 days",
      "“Pay now” jumps straight to recording the repayment; say “Tomorrow” and Pie will remember",
      "When someone has owed you for a while, Pie offers to nudge them for you"
    ]
  },
  {
    version: "972",
    date: "2026-11-10",
    "zh-Hant": [
      "更新更省流量：以後每次更新只下載有改到的部分，不用整個 App 重抓",
      "開啟更快：AI 拆單等到要用時才載入；別人記帳時只更新那一筆，不再整頁重新讀取",
      "修正：通知會在背景重複連線，久開會多耗電"
    ],
    "ja": [
      "アップデートの通信量を削減：今後は変更された部分だけをダウンロード",
      "起動を高速化：AI 解析は使うときに読み込み、他の人が記録したときはその 1 件だけを更新",
      "修正：通知がバックグラウンドで重複接続し、開きっぱなしだと電池を多く使う問題"
    ],
    "en": [
      "Lighter updates: from now on only the parts that changed are downloaded, not the whole app",
      "Faster: AI Splitting loads only when you use it, and when someone else records an expense only that entry is refreshed",
      "Fixed: notifications could open duplicate background connections and drain battery over time"
    ]
  },
  {
    version: "969",
    date: "2026-11-10",
    "zh-Hant": [
      "電腦版左側選單最上面有「＋ 記一筆」，每個幣別旁邊直接顯示你在那個幣別的款項",
      "電腦版幣別的總表／支出／還款／紀錄移進選單，頁首改成靠左的標題",
      "鍵盤快捷鍵：N 記一筆、H 回首頁、1–4 切分頁、/ 搜尋紀錄，按 ? 看全部",
      "平板橫放時左邊有只有圖示的窄選單"
    ],
    "ja": [
      "PC 版の左メニュー上部に「＋ 記録する」、各通貨の横に自分の残高を表示",
      "PC 版では通貨ページの総表／支出／返済／履歴をメニューに移動し、見出しを左寄せに",
      "キーボードショートカット：N 記録、H ホーム、1–4 タブ切替、/ 履歴検索。? で一覧",
      "タブレット横向きではアイコンだけの細いメニューを表示"
    ],
    "en": [
      "The desktop sidebar now starts with “+ New expense”, and each currency shows your balance next to it",
      "On desktop, a currency’s Overview / Expense / Repay / History live in the sidebar, and page titles are left-aligned",
      "Keyboard shortcuts: N new expense, H home, 1–4 switch tabs, / search history — press ? for the list",
      "Tablets in landscape get a slim icon-only sidebar"
    ]
  },
  {
    version: "966",
    date: "2026-11-10",
    "zh-Hant": [
      "電腦版左側選單加上頭像、群組切換、通知、深淺色切換和登出，頁首變得更清爽",
      "固定收支、活動頁也有通知鈴鐺了"
    ],
    "ja": [
      "PC 版の左メニューにアイコン・グループ切替・通知・ダークモード切替・ログアウトを追加し、ヘッダーをすっきり",
      "固定収支・イベントのページにも通知ベルを追加"
    ],
    "en": [
      "The desktop sidebar now holds your avatar, group switcher, notifications, dark-mode toggle and log out, so the header is cleaner",
      "The fixed-cost and events pages now have the notification bell too"
    ]
  },
  {
    version: "965",
    date: "2026-11-10",
    "zh-Hant": [
      "電腦版改版：左側選單一眼看到所有幣別和工具，首頁與總表分成左右兩欄",
      "電腦和平板上表單不再拉得很寬；固定支出、活動卡片排成兩欄",
      "手機上「我的款項」放到最上面，圖表的日期切換和週／月選單合成一行"
    ],
    "ja": [
      "PC 版を刷新：左のメニューで通貨とツールが一目でわかり、ホームと総表は 2 列表示に",
      "PC・タブレットでフォームが横に広がりすぎないように。固定支出とイベントのカードは 2 列に",
      "スマホでは「自分の残高」を一番上に。グラフの期間切替と週／月メニューを 1 行に"
    ],
    "en": [
      "Desktop redesign: a sidebar shows every currency and tool at a glance, and Home and the overview use two columns",
      "Forms no longer stretch across wide screens; fixed-cost and event cards sit in two columns on tablets and computers",
      "On phones, My Balance comes first, and the chart’s date and week/month controls share one row"
    ]
  },
  {
    version: "964",
    date: "2026-11-09",
    "zh-Hant": [
      "彈出視窗關掉時也有動畫；手機上可以往下拖把視窗關掉",
      "動畫改得更平順，切換深色模式時整頁一次換好",
      "金額數字等寬，上下排得更整齊",
      "報名活動後，人數條和頭像會有小動畫"
    ],
    "ja": [
      "ポップアップを閉じるときもアニメーション。スマホでは下にスワイプして閉じられます",
      "アニメーションをよりなめらかに。ダークモード切替時は画面全体が一度に切り替わります",
      "金額の数字を等幅にして、縦にきれいにそろうように",
      "イベントに参加すると、人数バーとアイコンが小さく動きます"
    ],
    "en": [
      "Pop-ups now animate when they close too, and on phones you can swipe them down to close",
      "Smoother animations, and switching dark mode changes the whole page at once",
      "Amounts use even-width digits so they line up neatly",
      "Joining an event gives a small animation on the head count and avatars"
    ]
  },
  {
    version: "963",
    date: "2026-11-09",
    "zh-Hant": [
      "點開兩人的往來明細，可以「複製轉帳資訊」：金額和對方的收款帳戶一次複製，直接貼到聊天室",
      "通知清單改成彈出視窗，手機上從底部滑出，比較好讀"
    ],
    "ja": [
      "2 人の取引明細で「振込情報をコピー」：金額と相手の受取口座をまとめてコピーして、そのままチャットに貼れます",
      "通知一覧をポップアップに変更。スマホでは下から表示されて読みやすく"
    ],
    "en": [
      "In the details between two people, “Copy payment details” copies the amount and their payment account so you can paste it into your chat",
      "Notifications now open in a pop-up — a bottom sheet on phones, easier to read"
    ]
  },
  {
    version: "962",
    date: "2026-11-09",
    "zh-Hant": [
      "修正：按「下載 APK」沒有反應",
      "頁面開啟更快：只載入你使用的語言"
    ],
    "ja": [
      "修正：「APK をダウンロード」を押しても反応しない問題",
      "ページの表示を高速化：使用中の言語だけを読み込むように"
    ],
    "en": [
      "Fixed: tapping “Download APK” did nothing",
      "Faster pages: only your language is loaded"
    ]
  },
  {
    version: "961",
    date: "2026-11-09",
    "zh-Hant": [
      "首頁新增「今天」卡片：要填金額的固定支出、今天會自動記的帳、今天的活動都集中在這裡",
      "活動可以「加入行事曆」，App 會直接打開手機行事曆；結束的活動可以「再辦一次」",
      "固定支出可以依類別看每月花多少，或看接下來 30 天會記哪些",
      "彈出視窗可以用返回鍵、點旁邊或 Esc 關掉；打過字的話會先問一句",
      "按鈕和小字放大，手機上比較好按、好讀",
      "修正：半夜到早上 8 點記帳，日期會變成昨天",
      "修正：結算活動時網路不穩，可能重複記兩筆"
    ],
    "ja": [
      "ホームに「今日」カードを追加：金額入力が必要な固定支出、今日自動記録される支出、今日のイベントをまとめて表示",
      "イベントを「カレンダーに追加」できるように（アプリではスマホのカレンダーが直接開きます）。終わったイベントは「もう一度開催」できます",
      "固定支出をカテゴリ別の月額や、今後 30 日の予定で確認できるように",
      "ポップアップは戻るボタン・外側タップ・Esc で閉じられるように。入力途中なら確認します",
      "ボタンと小さい文字を大きくして、スマホで押しやすく読みやすく",
      "修正：深夜〜朝 8 時に記録すると日付が前日になる問題",
      "修正：イベント精算時に通信が不安定だと二重に記録されることがある問題"
    ],
    "en": [
      "A new “Today” card on Home: fixed costs that need an amount, what gets auto-recorded today, and today’s events",
      "Events can be added to your calendar (the app opens your phone’s calendar directly), and past events can be run again",
      "Fixed costs can be viewed by category with a monthly total, or as a timeline of the next 30 days",
      "Close pop-ups with the back button, a tap outside, or Esc — you’ll be asked first if you typed something",
      "Bigger buttons and small text, easier to tap and read on phones",
      "Fixed: expenses recorded between midnight and 8am got yesterday’s date",
      "Fixed: closing an event on a shaky connection could record it twice"
    ]
  }
];
