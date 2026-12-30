// ============================================================
// 自動選類別的補充詞庫（v1077）：只有選類別的時候才載（記一筆、固定支出、拍收據），
// 看帳的頁面不用等它。基本詞庫是 category-words.js。
//
//   things：菜名、東西、服務。跟基本詞庫一樣算分。
//   shops ：連鎖店、品牌、景點。分數固定比東西低：「大阪城 停車費」看停車費，「無印 拖鞋」看拖鞋。
//
// 每個字串用 | 隔開，照主題分段。只放全國性的連鎖、品牌和一般名詞，不放從帳目裡看來的小店。
// 繁簡、日文漢字的不同寫法（雞鶏鸡、鋪舖舗）在 currencies.js 的 catText 統一，這裡寫一種就好。
// 改完跑 tests/category-test.mjs 和 tests/category-memory-test.mjs。
// ============================================================
window.SB_CATEGORY_MORE = {
  // 兩個字一組，前面的換成後面的：日文漢字、簡體字 → 繁體
  same: "郷鄉舗鋪舖鋪麺麵麪麵鶏雞鷄雞焼燒塩鹽寿壽豊豐広廣駅驛薬藥壱壹円圓会會国國図圖売賣読讀気氣県縣区區鉄鐵観觀覧覽楽樂団團画畫絵繪帰歸沢澤浜濱斎齋斉齊竜龍滝瀧桜櫻栄榮営營学學実實宝寶専專対對帯帶庁廳応應戦戰払拂拝拜検檢歯齒湾灣満滿産產発發真眞稲稻窓窗続續総總蔵藏芸藝荘莊訳譯軽輕転轉辺邊酔醉釈釋銭錢録錄関關険險隣鄰雑雜霊靈頼賴舘館髪髮黒黑両兩来來仏佛仮假伝傳価價児兒処處剤劑労勞参參双雙変變巻卷当當旧舊昼晝暦曆条條歓歡渋澀渓溪済濟温溫湿濕瀬瀨猫貓畳疊礼禮禅禪糸絲経經緑綠缶罐蛍螢装裝遅遲醸釀静靜顔顏撹攪饭飯鸡雞鱼魚虾蝦汤湯饮飲馆館药藥车車门門电電费費购購机機场場烧燒锅鍋饼餅饺餃馄餛饨飩馒饅头頭凉涼冻凍鲜鮮猪豬鸭鴨鹅鵝卤滷鹵滷酱醬盐鹽丝絲块塊个個万萬与與东東严嚴丰豐临臨为為丽麗义義乐樂乔喬乡鄉书書买買乱亂云雲亚亞产產亲親仅僅从從仓倉们們众眾优優伞傘传傳伤傷体體侨僑债債储儲儿兒兑兌兰蘭关關兴興养養冈岡写寫军軍农農冲沖决決净淨减減凤鳳凯凱击擊刘劉则則刚剛创創别別剂劑剑劍剧劇办辦务務动動励勵劳勞势勢医醫华華协協单單卖賣卫衛厂廠厅廳历歷压壓厨廚县縣发發叶葉号號听聽启啟员員响響园園围圍图圖圆圓圣聖坏壞垫墊备備复復够夠夹夾奖獎妆妝妇婦妈媽娱娛婴嬰孙孫宁寧宠寵宽寬宾賓导導将將尔爾层層屿嶼岁歲岛島币幣师師帐帳帮幫带帶庆慶库庫应應庙廟废廢开開异異张張弹彈归歸录錄忆憶总總恋戀戏戲战戰户戶扫掃扬揚护護报報担擔择擇挂掛换換据據损損摄攝摆擺数數断斷无無时時显顯晒曬晓曉暂暫术術杂雜权權杨楊极極构構枣棗枪槍柜櫃标標栈棧树樹样樣桥橋检檢楼樓欢歡欧歐残殘毕畢汇匯汉漢沟溝洁潔测測济濟浆漿涂塗润潤涩澀渔漁滨濱灯燈灵靈炉爐点點炼煉烂爛烟煙热熱爱愛狮獅独獨猎獵现現环環玛瑪疗療盘盤盖蓋监監码碼砖磚确確离離种種积積称稱稳穩窝窩竞競笔筆简簡签簽篮籃类類粤粵粮糧红紅约約级級纪紀纸紙线線綫線练練组組细細织織终終经經结結给給络絡绝絕统統维維绿綠缆纜缘緣缴繳网網罗羅罚罰职職联聯肠腸肤膚胶膠脏髒脑腦腊臘艺藝节節芦蘆苏蘇苹蘋荐薦获獲营營萝蘿蒋蔣蓝藍补補见見规規视視览覽觉覺计計订訂认認让讓训訓记記讲講许許论論设設访訪证證识識诊診试試诗詩话話详詳语語说說请請课課调調贝貝负負财財责責货貨质質贴貼贵貴贸貿赁賃资資赏賞赔賠赛賽赠贈赶趕跃躍轨軌转轉轮輪软軟轻輕载載较較辆輛边邊达達过過运運还還这這进進远遠连連迟遲选選递遞邮郵邻鄰郑鄭酿釀针針钓釣钟鐘钢鋼钥鑰钱錢铁鐵铃鈴银銀铺鋪链鏈销銷锁鎖镇鎮镜鏡长長间間闲閒阁閣队隊阳陽阴陰际際陆陸险險陈陳隐隱难難雾霧韩韓页頁顶頂项項顺順顾顧预預领領颜顏额額风風飞飛饰飾饱飽驾駕骑騎验驗鲁魯鲍鮑鳗鰻鸟鳥鸣鳴鹤鶴麦麥龙龍龟龜峯峰羣群亀龜遊游臺台后後",
  things: {
    food: [
      // 台灣小吃、熱炒、便當
      "燒雞|烤雞|土雞|鹹水雞|板條|米苔目|米篩目|肉羹|土魠魚|虱目魚|擔仔麵|切仔麵|陽春麵|麻醬麵|爌肉|雞絲飯|鵝肉|燒酒雞|四神湯|貢丸湯|魚丸湯|豬血湯|豆干|百頁|皮蛋|蔥油餅|韭菜盒|餡餅|蝦捲|蝦仁飯|鴨賞|卜肉|糕渣|客家小炒|薑絲大腸|菜脯蛋|桶仔雞|甕仔雞|放山雞|片皮鴨|佛跳牆|拉面|炒面|湯面|面條|面包|方便面|意面|涼面|拌面|面館|小面|小米粥|mo mo paradise|momo paradise|洋蔥圈",
      // 鍋、燒肉、海鮮
      "鋤燒|牛小排|肋眼|菲力|丁骨|龍蝦|帝王蟹|松葉蟹|毛蟹|大閘蟹|小卷|透抽|海參",
      // 日本料理
      "烏冬|素麵|手捲|蛋包飯|唐揚|味噌湯|納豆|玉子燒|茶碗蒸|もつ鍋|水炊き|ちゃんぽん|かつ丼|天丼|カレー|オムライス|ハンバーグ|駅弁|ジンギスカン|うなぎ|ひつまぶし|牛タン|モーニング|ランチ|ディナー|夕食|朝食|昼食|惣菜|食パン|メロンパン|サンドイッチ|チキン|ピザ|パスタ|ステーキ",
      // 韓國
      "年糕|人蔘雞|冷麵|醬蟹|血腸|魚板|飯捲|牛骨湯|一隻雞|순두부|전복죽|어묵|고기|점심|저녁|아침",
      // 東南亞、港澳、印度
      "打拋|瑪莎曼|冬蔭|涼拌青木瓜|船麵|椰漿飯|坦都里|車仔麵|公仔麵|蝦餃|奶黃包|菠蘿包|菠蘿油|撈麵|煎釀三寶|魚蛋|som tam|khao soi|khao man gai|massaman|nasi lemak|nasi goreng|rendang|bak kut teh|chicken rice|hokkien mee|char kway teow|roti canai|bun cha|bun bo hue|goi cuon|com tam|ข้าว|ข้าวมันไก่|ผัดไทย|ต้มยำ|ส้มตำ|ก๋วยเตี๋ยว|หมูกระทะ|ข้าวเหนียวมะม่วง|อาหาร|phở|bún|bánh mì|cơm|nhà hàng",
      // 中國菜、涼菜、主食
      "烤魚|剁椒魚頭|回鍋肉|夫妻肺片|口水雞|毛血旺|重慶小麵|擔擔麵|螺螄粉|酸辣粉|過橋米線|米線|涼皮|肉夾饃|大盤雞|手抓飯|煎餅果子|羅宋湯|東坡肉|獅子頭|蓋飯|稀飯|鹹粥|皮蛋瘦肉粥|麻辣香鍋|缽缽雞",
      // 西餐、早午餐
      "帕尼尼|法國菜|油封鴨|墨西哥捲|鷹嘴豆泥|班尼迪克蛋|歐姆蛋|水煮餐|波奇|poke bowl|carbonara|cheeseburger|chicken wings|wings|fish and chips|ribs|brisket|hot dog|shawarma|gyro|hummus|ceviche|clam chowder|seafood|udon|soba|tempura|tonkatsu|okonomiyaki|takoyaki|yakiniku|yakitori|donburi|katsu|bibimbap|bulgogi|kimchi|tteokbokki|gimbap|samgyeopsal|dumplings|fried rice|hotpot|hot pot|shabu|congee|appetizer|leftovers|takeaway|catering|deli|brasserie|cantina|gastropub|food court|food truck|street food|cafeteria",
      // 食材、零食
      "杯麵|海苔|起司|乳酪|鮮乳坊|法棍|歐包|芭樂|柳丁|水蜜桃|哈密瓜|榴槤|荔枝|釋迦|火龍果|酪梨|番茄|高麗菜|花椰菜|菇類|金針菇|洋蔥|食用油"
    ],
    drink: [
      "青草茶|檸檬水|檸檬茶|金桔檸檬|甘蔗汁|汽水|椰子水|康普茶|ウイスキー",
      "dirty|濾掛|flat white|drip coffee|coffees|café|hojicha|iced tea|lemonade|soda|coke|sprite|hot chocolate|cocoa",
      "芒果冰|雞蛋仔|布朗尼|花生湯|點心盒|可可|cheesecake|custard|macarons|crepe|waffles|pancakes|brownie|cookie|cookies|sundae|parfait|mochi|desserts|patisserie|afternoon tea",
      "精釀|馬格利|蘭姆|酒錢|開瓶費|續攤|craft beer|red wine|white wine|prosecco|makgeolli|cocktails|mojito|margarita|gin tonic|sangria|winery|wine bar|cover charge",
      "ほうじ茶|ジュース|タピオカ|アイスクリーム|ワッフル|どら焼き|たい焼き|洋菓子|飲み物|二次会|飲み会|카페|아이스크림|음료|กาแฟ|ชานม|เบียร์|ขนม|cà phê|trà sữa|bia"
    ],
    transit: [
      "來回票|單程票|劃位|日票|一日券|rail pass|day pass|夜巴|利木津|接駁|莒光號|渡船|轉乘|腳踏車|自行車租借|light rail|shuttle bus|airport express|water taxi|top up|bike share",
      "乗車券|回数券|รถไฟ|รถเมล์|รถไฟฟ้า|vé tàu|xe buýt"
    ],
    car: [
      "接機|送機|還車|車損|安心險|免責險|兒童座椅|油費|九五|九二|過路|違停|補胎|道路救援|uber ride|motorbike rental|parking fee|oil change|mechanic|roadside",
      "高速道路|送迎|주유|톨게이트|แท็กซี่|รถเช่า|น้ำมัน|ที่จอดรถ|taxi sân bay|xăng"
    ],
    flight: [
      "廉航|行李加購|訂位費|升等|flights|plane ticket|checked bag|baggage fee|extra baggage|seat selection|手荷物|受託手荷物|ตั๋วเครื่องบิน|vé máy bay"
    ],
    hotel: [
      "城市稅|旅社|旅舍|別墅|行館|文旅|續住|小木屋|大眾湯|入湯稅|hostels|guest house|homestay|bnb|accommodations|city tax|hot spring|late checkout",
      "宿代|入湯料|入浴料|スーパー銭湯|キャンプ場|グランピング|숙소|온천|โรงแรม|ที่พัก|รีสอร์ท|khách sạn"
    ],
    ticket: [
      "入園|套票|早鳥票|年票|導覽|跟團|團費|小費導遊|導遊|體驗課|烘焙課|金工|皮革課|水肺|水上摩托車|拖曳傘|滑翔傘|抱石|雪具|雪具租借|雪場|騎馬|密室|娃娃機|一番賞|網咖|包廂|夜唱|音樂祭|畫展|漫展|同人展|動漫展|報名費|賞花|看展|夜景|燈會|攝影棚|寫真|拍貼|大頭貼|占卜|算命|塔羅",
      "entrance fee|entry fee|water park|billiards|arcade|board games|golf|lift pass|surfing|kayak|kayaking|rafting|paragliding|zipline|hiking tour|city tour|day trip|day tour|tour guide|cruise|boat tour|whale watching|cooking class|workshop|foot massage|yoga|pilates|swimming|marathon|badminton|tennis|basketball|baseball|soccer|football match|gacha|photobooth",
      "入場料|入館料|入園料|観光|観光船|遊覧船|遊園地|ボウリング|ゲームセンター|ガチャ|ガチャガチャ|くじ|一番くじ|プリクラ|体験|スノボ|入場|입장료|수족관|동물원|전망대|찜질|스키|ค่าเข้า|พิพิธภัณฑ์|นวด|สปา|vé vào cửa"
    ],
    shopping: [
      // 日用品、清潔、藥妝
      "洗衣球|清潔劑|漂白水|抹布|除濕劑|芳香劑|擴香|蠟燭|延長線|轉接頭|插座|收納|衣架|曬衣架|暖暖包|水杯|馬克杯|筷子|鍋具|砧板|菜刀|保鮮膜|保鮮盒|夾鏈袋|塑膠袋|購物袋|環保袋|洗髮乳|護髮|香皂|身體乳|洗面乳|粉餅|唇膏|眼影|睫毛膏|眉筆|腮紅|棉條|化妝棉|家用品|消耗品|日誌",
      // 衣服、配件、包
      "上衣|風衣|針織|大學t|踢恤|短t|長t|短褲|西裝|跑鞋|涼鞋|雨鞋|毛帽|手鍊|蛙鏡",
      // 電子、家具、文具、玩具
      "保護貼|電腦|印表機|底片|拍立得|腳架|遊戲機|空氣清淨機|掃地機器人|床單|毛毯|地毯|檯燈|層架|螺絲|油漆|紙箱|手帳|貼紙|書籍|教科書|積木|應援|卡牌|寶可夢卡|拼圖|明信片|乾燥花|聖誕樹|扇子|風鈴|團購|代購|網購|周年慶|賣場|量販|選物店|五金|書局",
      "toilet paper|tissue|tissues|detergent|shampoo|conditioner|body wash|soap|toothbrush|toothpaste|sunscreen|skincare|makeup|lipstick|perfume|cosmetics|contact lenses|household|supplies|clothing|tshirt|hoodie|coat|sweater|jeans|shorts|skirt|dress|sneakers|sandals|underwear|gloves|backpack|suitcase|wallet|jewelry|earrings|necklace|sunglasses|electronics|charger|cable|power bank|adapter|headphones|earbuds|keyboard|laptop|camera|mattress|pillow|blanket|towel|towels|lamp|bookstore|stationery|toys|figurine|merch|merchandise|present|presents|flowers|bouquet|grocery store|department store|flea market",
      "文房具|洋服|靴|靴下|傘|化粧品|日焼け止め|シャンプー|歯ブラシ|ティッシュ|トイレットペーパー|洗剤|ゴミ袋|レジ袋|イヤホン|フィギュア|グッズ|ぬいぐるみ|おもちゃ|プレゼント|デパート|商店街|買い出し|마트|옷|신발|시장|휴지|세제|ของฝาก|เสื้อ|รองเท้า|ห้าง|ตลาด|เซเว่น|siêu thị|chợ|quà"
    ],
    medical: [
      "回診|開刀|體檢|x光|超音波|耳鼻喉|小兒科|婦產科|中醫|整骨|身心科|酒精棉|生理食鹽水|藥水|人工淚液|藥膏|處方|鈣片|clinic visit|emergency room|dental|orthodontist|physical therapy|physio|vaccine|vaccination|meds|painkillers|paracetamol|band aid|vitamins|supplements|face mask|masks|covid test|checkup",
      "歯科|絆創膏|マスク|ワクチン|마스크|โรงพยาบาล|คลินิก|bệnh viện|thuốc"
    ],
    network: [
      "e sim|月租費|prepaid sim|data plan|wifi rental|mobile bill|携帯代|スマホ代|レンタルwifi|통신비|ซิม"
    ],
    bills: [
      "光纖|保全|打掃|洗冷氣|除蟲|維修|旅遊險|家庭方案|影音平台|deposit rent|utility bill|housekeeping|cleaning service|plumber|repair|repairs|moving",
      "ネット代|インターネット代|共益費|旅行保険|引っ越し|修理|인터넷비|보험|ค่าเช่า|ค่าน้ำ|ค่าไฟ|tiền nhà|tiền điện|tiền nước"
    ],
    general: [
      "日記|美容院|郵寄|快遞|包裹|證件照|規費|手續費|匯費|罰款|補習|代墊|還錢|零用錢|公費|公積金|寵物|寵物美容|小費|hair salon|manicure|shipping|courier|printing|visa fee|service fee|bank fee|coin locker|locker|luggage storage|cat litter|tip|tips|クリーニング|コインランドリー|コインロッカー|散髪|ネイル|送料|郵便|手数料|罰金|お年玉|ご祝儀|미용실|빨래|세탁|택배|수수료|보관함|ทิป"
    ]
  },
  shops: {
    food: [
      // 台灣連鎖
      "石二鍋|涮乃葉|六扇門|錢都|小蒙牛|品田牧場|尬鍋|田季發爺|一頭牛|上閤屋|貴族世家|孫東寶|赤鬼|鬥牛士|茹絲葵|非常泰|1010湘|時時香|大心|饗泰多|島語|點點心|21世紀風味館|弘爺|拉亞|早安山丘|q burger|蕃茄村|美又美|永和豆漿|豆漿大王|池上飯包|正忠排骨|梁社漢|福勝亭|銀座杏子|知多家|吉豚屋|丸龜製麵|稻禾|屯京|山頭火|豚人|五之神|三田製麵|金子半之助|大呼過癮|貳樓|樂子|薄多義|古拉爵|洋朵|小赤佬|老先覺|鍋sogood|涮八方|天外天|兩餐|韓姜熙|豆府|起家雞|水貨烤魚|湊湊|橘色涮涮屋|辛殿|詹記麻辣|太和殿|高記|京鼎樓|周氏蝦捲|赤崁擔仔麵|富霸王|林聰明沙鍋魚頭|林東芳|段純貞|路易莎早餐|樂天皇朝|朱記|鄉村餡餅粥|春水堂麵|吳寶春|哈肯舖|莎士比亞烘焙|馬可先生|巴黎波波|一之鄉|紅葉蛋糕麵包|禾乃川",
      // 西式、速食
      "麥噹噹|mcdonald s|mos burger|domino s|subway三明治|taco bell|wendys|wendy s|carl s jr|panda express|chick fil a|chili s|tgi fridays|outback|ihop|dennys|denny s|cheesecake factory|panera|pret a manger|nando s|wagamama|greggs|jollibee|hard rock cafe|bubba gump|olive garden|deliveroo|戶戶送|just eat|grab food|grabfood|gofood|line man|出前館|쿠팡이츠|美團|餓了麼|wolt",
      // 日本
      "なか卯|松のや|ジョナサン|バーミヤン|デニーズ|ロイヤルホスト|ココス|びっくりドンキー|ビックリドンキー|ジョイフル|coco curry|壱番屋|ゴーゴーカレー|リンガーハット|幸楽苑|日高屋|大阪王将|王将|暖暮|六厘舎|蒙古タンメン中本|町田商店|来来亭|はなまるうどん|ウエスト|築地銀だこ|銀だこ|551蓬莱|蓬莱|牛角|安楽亭|温野菜|木曽路|しゃぶ葉|かごの屋|とんかつまい泉|まい泉|さぼてん|天丼てんや|てんや|つるとんたん|いきなりステーキ|ペッパーランチ|鳥メロ|魚民|白木屋|和民|ワタミ|塚田農場|世界の山ちゃん|風来坊|だるま|ほっともっと|ロッテリア|フレッシュネス|モスバーガー|マクドナルド|マック|ケンタッキー|ファーストキッチン|千房|道頓堀 くくる|蟹道樂|かに道楽|神座|ひつまぶし備長|矢場とん|鶴橋風月|ぼてぢゅう|kura sushi|hama sushi|ichiran|ippudo|marugame|torikizoku|tenya|gyu kaku|ootoya",
      // 韓國、港澳、東南亞
      "bbq chicken|푸라닭|교촌|맘스터치|mom s touch|롯데리아|lotteria|이삭토스트|isaac toast|egg drop|에그드랍|본죽|bonjuk|한솥|백종원|홍콩반점|土俗村|陳玉華|姜虎東|大家樂|大快活|美心|太興|譚仔|譚仔三哥|三哥米線|翠華|蘭芳園|金華冰廳|澳洲牛奶公司|鏞記|甘牌|蓮香樓|陸羽|點都德|陶陶居|西貝|外婆家|太二|呷哺|呷哺呷哺|楊國福|沙縣|黃燜雞|老鄉雞|真功夫|永和大王|德克士|華萊士|塔斯汀|小楊生煎|全聚德|狗不理|mk restaurant|mk suki|after you dessert cafe food|bar b q plaza|sizzler|shabushi|oishi|terminal 21 food court|pier 21|thip samai|thipsamai|jay fai|baan khanitha|greyhound cafe|kub kao kub pla|somboon seafood|建興酒家|水門雞飯|紅大哥|ptt cafe food|old chang kee|ya kun|亞坤|toast box|din tai fung|jumbo seafood|松發|song fa|no signboard|secret recipe|marrybrown|highlands food|quan an ngon|pho thin",
      // 夜市、美食街
      "一中街|基隆廟口|黑門市場|錦市場|築地市場|築地場外|豐洲市場|近江町市場|二條市場|柳橋連合市場|廣藏市場|通仁市場|鷺梁津"
    ],
    drink: [
      // 手搖、茶
      "鶴茶樓|茶の魔手|茶之魔手|大茗|再睡五分鐘|幸福堂|貢茶|喫茶趣|sharetea|功夫茶|烏弄|花好月圓|白巷子|丸作食茶|上宇林|橘子工坊|圓石|米塔黑糖|黑糖飛舞|吃茶三千|御私藏|特好喝|茶聚|happy lemon|快樂檸檬|the alley|鹿角巷|奈雪|霸王茶姬|蜜雪冰城|茶顏悅色|茶百道|古茗|滬上阿姨|一點點|1點點|tiger sugar|chagee|koi the|koi thé|chicha san chen|ochaya|amazon cafe|原萃|茶裏王|純喫茶|麥香|泰山純水",
      // 咖啡
      "85度|85c|西雅圖極品|多那之|黑沃|ikari|simple kaffa|エクセルシオール|ucc cafe|サンマルク|pronto|ルノアール|costa coffee|peet s|dunkin donuts|瑞幸|luckin|manner|mccafe|megacoffee|mega coffee|컴포즈|compose coffee|ediya|투썸|twosome|a twosome place|hollys|paik s|angel in us|cafe bene|cafe amazon|highlands coffee|cong caphe|cộng cà phê|trung nguyen|the coffee house|phuc long|kopitiam|old town white coffee|pacific coffee",
      // 甜點、冰、酒
      "鮮芋仙|meet fresh|冰讚|永康冰館|辛發亭|黑岩黑砂糖|哈根達斯|haagen dazs|酷聖石|cold stone|莫凡彼|mövenpick|baskin robbins|サーティワン|dairy queen|ben and jerry s|gong gong ice|mister donut|mister donuts|多拿滋|ミスド|ミスタードーナツ|クリスピークリーム|lady m|塔吉特|tarte|深夜裡的法國手工甜點|亞尼克|yannick|起士公爵|法朵|山田村一|元樂|諾貝爾奶凍|一之軒|le tao|letao|六花亭|石屋製菓|北菓樓|銀座木村家|虎屋|中村藤吉|伊藤久右衛門|辻利|茶寮都路里|祇園辻利|祇園小石|nana s green tea|鶴屋吉信|pablo|bake cheese|beard papa|ビアードパパ|シャトレーゼ|chateraise|不二家|コージーコーナー|ゴディバ|godiva|パリバゲット|paris baguette|巴黎貝甜|tous les jours|多樂之日|설빙|sulbing|雪冰|배스킨라빈스|베라|許留山|安德魯餅店|瑪嘉烈|檀島|泰昌|after you|swensen s|mango tango|llaollao|yogurtland|pinkberry|crumbl|insomnia cookies|see s candies|magnolia bakery|金色三麥|gordon biersch|臺虎|taihu|掌門精釀|啜飲室|sunmai|buckskin|柏克金|直火人|asahi|kirin beer|suntory|三得利|sapporo beer|yebisu|heineken|海尼根|corona beer|金牌台啤|台啤"
    ],
    transit: [
      "thsr|環狀線|阿里山小火車|阿里山林鐵|moovo|悠遊付|hayakaken|rapit|京急|京成|東急|東京metro|都營|大阪metro|御堂筋線|御堂筋|山手線|narita express|sunqパス|sunq pass|willer|willer express|昇龍道|相鐵|江之電|箱根登山|korail|코레일|arex|서울메트로|octopus card|天星小輪|叮叮車|金巴|ezlink|smrt|sbs transit|mrt|lrt|bts skytrain|bts|airport rail link|rabbit card|chao phraya boat|chao phraya express|昭披耶河交通船|touch n go|rapidkl|ktm|klia ekspres|歐洲之星|eurail|interrail|deutsche bahn|trenitalia|italo|oebb|national rail|tfl|oyster card|caltrain|metrocard|greyhound bus|megabus|flixbus|citi bike|docomo bike|luup|hello cycling|ofo"
    ],
    car: [
      "55688|優步|yoxi|line go|kakao t|日本交通|艾維士|gosmart|go smart|gogoro network|times car|timescar|orix rent|orixレンタカー|オリックスレンタカー|トヨタレンタカー|トヨタレンタリース|nippon rent|ニッポンレンタカー|日産レンタカー|ニコニコレンタカー|ots rent|lotte rent|쏘카|socar|cpc|台亞|速邁樂|山隆|エネオス|出光|コスモ石油|昭和シェル|shell station|bp station|exxon|chevron|caltex|petronas|petrolimex|gs칼텍스|s oil|sk에너지|車麗屋|times停車|times parking|三井のリパーク|repark|城市車旅|台灣聯通|俥亭|歐特儀|遠通電收|autobacs|yellow hat|jaf|nexco"
    ],
    flight: [
      "uni air|mandarin airlines|遠航|peach aviation|peach航空|zipair|spring airlines|solaseed|skymark|air do|starflyer|韓亞|jeju air|jin air|tway|티웨이|air busan|易斯達|eastar|aero k|cathay|香港快運|hk express|air macau|中國國航|air china|thai airways|泰獅航|thai lion|air asia|vietnam airlines|bamboo airways|malaysia airlines|cebu pacific|宿霧太平洋|garuda|印尼鷹航|qatar airways|阿提哈德|etihad|turkish airlines|漢莎|finnair|ryanair|easyjet|wizz air|vueling|qantas|air new zealand|united airlines|delta air|air canada|southwest airlines|alaska airlines|jetblue|skyscanner|google flights"
    ],
    hotel: [
      "booking com|愛彼迎|trivago|asiayo|jalan|じゃらん|楽天トラベル|rakuten travel|yanolja|야놀자|여기어때|東横イン|東橫|toyoko inn|ドーミーイン|ルートイン|スーパーホテル|comfort hotel|コンフォートホテル|リッチモンドホテル|ダイワロイネット|相鐵fresa inn|相鉄フレッサイン|fresa inn|mystays|マイステイズ|sotetsu|monterey|monterey hotel|蒙特利|ホテルモントレ|三井ガーデンホテル|washington hotel|ワシントンホテル|villa fontaine|unizo|candeo|カンデオ|vessel hotel|jr東日本飯店|granvia|ホテルグランヴィア|new otani|新大谷|omo7|omo5|9h|nine hours|ナインアワーズ|first cabin|湯快リゾート|大江戸温泉物語|極楽湯|スパワールド|spa world|spaworld|由布院|湯布院|別府地獄|箱根湯本|登別|指宿|關子嶺|湯圍溝|courtyard|st regis|le meridien|艾美|moxy|aloft|four points|君悅|grand hyatt|park hyatt|hyatt regency|hyatt place|andaz|doubletree|hampton inn|hampton by hilton|conrad|康萊德|crowne plaza|皇冠假日|智選假日|kimpton|indigo hotel|mercure|美居|pullman hotel|sofitel|索菲特|accor|雅高|shangri la|香格里拉|mandarin oriental|文華東方|peninsula hotel|wyndham|ramada|banyan tree|centara|dusit|anantara|amari|avani|oyo|citizenm|premier inn|travelodge|晶華|晶英|捷絲旅|just sleep|福容|福華|君品|雲品|老爺行旅|煙波|和逸|凱達|義大皇家|義大天悅|長榮桂冠|長榮鳳凰|日月千禧|兆品|馥蘭朵|承億|洛碁|丹迪|台北花園|薆悅|富信|新驛|六福萬怡|寒舍|lotte hotel|shilla stay|신라스테이|nine tree|나인트리|glad hotel|lub d|mad monkey"
    ],
    ticket: [
      // 樂園、訂票、影城、唱歌
      "disney world|ディズニーランド|ディズニーシー|吉卜力|三鷹之森|富士急|富士急ハイランド|三麗鷗|puroland|sanrio puroland|ナガシマ|豪斯登堡|huis ten bosch|ハウステンボス|nintendo museum|knott s berry|six flags|busch gardens|海洋世界|seaworld|海洋公園|ocean park|everland|樂天世界|lotte world|lotte sky|ripley|杜莎夫人|madame tussauds|kidzania|義大遊樂|小人國|尚順育樂|西湖渡假村|埔心牧場|頑皮世界|清境農場|飛牛牧場|初鹿牧場|x park|屏東海生館|海生館|國立海洋生物博物館|野柳|客路|get your guide|viator|拓元|tixcraft|ticketmaster|eventbrite|寬宏|寬宏售票|年代售票|兩廳院|兩廳院售票|opentix|ibon售票|kktix|eplus|イープラス|ローチケ|interpark|인터파크|yes24 ticket|vieshow|in89|喜滿客|toho cinemas|toho|tohoシネマズ|cgv|롯데시네마|메가박스|星聚點|享溫馨|凱悅ktv|銀櫃|ジャンカラ|カラオケの鉄人|joysound|tom s world|round1|round 1|ラウンドワン|gigo|taito station|タイトーステーション|namco|sega|アニメイトカフェ|gashapon|bandai namco cross store|清水寺",
      // 遊戲、運動、演出
      "nintendo eshop|eshop|playstation store|ps store|psn|xbox game pass|epic games|riot points|原神|星穹鐵道|崩壞|world gym|fitness factory|chocozap|anytime fitness|curves|統一7eleven獅|台鋼雄鷹|富邦勇士|台北大巨蛋|大巨蛋|小巨蛋|tokyo dome|東京巨蛋|東京ドーム|京セラドーム|甲子園|yankee stadium|fuji rock|summer sonic|coachella|簡單生活節|大港開唱|太陽劇團|cirque du soleil|寶塚|歌舞伎|相撲",
      // 台灣景點
      "台北101觀景台|科博館|國立自然科學博物館|科工館|科教館|當代藝術館|北美館|國美館|高美館|南美館|華山文創|華山1914|松菸|松山文創|駁二|駁二藝術特區|台北市立動物園|九族纜車|合歡山|武陵農場|福壽山農場|杉林溪|溪頭|奧萬大|太平山|太平雲梯|棲蘭|墾丁|蘭嶼|綠島|澎湖花火節|小琉球|龜山島|赤崁樓|安平古堡|安平樹屋|億載金城|四草綠色隧道|紅毛城|淡水漁人碼頭|九份|十分天燈|放天燈|平溪天燈|猴硐|水金九|傳藝中心|宜蘭傳藝|幾米|彩虹眷村|審計新村|台灣燈會|鹽水蜂炮",
      // 日本景點
      "tokyo tower|渋谷スカイ|澀谷sky|淺草寺|明治神宮|增上寺|東京都廳|新宿御苑|葛西臨海|江之島|鎌倉大佛|長谷寺|蘆之湖|雕刻之森|大涌谷|富士山五合目|河口湖|忍野八海|日光東照宮|輕井澤|白川鄉|合掌村|高山陣屋|上高地|立山黑部|雪之大谷|兼六園|金澤21世紀|名古屋城|熱田神宮|伊勢神宮|大阪城|大阪城天守閣|天守閣|梅田藍天|空中庭園|あべのハルカス|harukas|天保山|金閣寺|銀閣寺|二條城|伏見稻荷|嵐山|嵐山小火車|嵯峨野|天龍寺|三十三間堂|東寺|平等院|宇治|貴船|鞍馬|醍醐寺|奈良公園|鹿仙貝|東大寺|春日大社|姬路城|神戶港塔|六甲山|北野異人館|宮島|原爆資料館|平和紀念資料館|岡山城|鳥取砂丘|松江城|出雲大社|道後|松山城|高知城|太宰府|福岡塔|海之中道|志賀島|柳川遊船|熊本城|阿蘇|高千穗|櫻島|首里城|美麗海|沖繩世界|玉泉洞|古宇利|小樽運河|旭山|五稜郭|函館山|富良野|美瑛|青池|藏王|銀山溫泉|弘前城|二世古|niseko|白馬|苗場|gala湯澤|ガーラ湯沢|長岡花火|隅田川花火|睡魔祭|祇園祭|天神祭",
      // 韓國、港澳、東南亞、歐美景點
      "景福宮|昌德宮|德壽宮|北村韓屋|n首爾塔|南山塔|首爾塔|n서울타워|63大廈|63빌딩|韓國民俗村|南怡島|小法國村|晨靜樹木園|鐵道自行車|레일바이크|海雲台|甘川洞|松島纜車|樂天塔|경복궁|남이섬|太平山頂|山頂纜車|peak tram|the peak|昂坪纜車|天際100|sky100|m+博物館|大三巴|澳門塔|威尼斯人|新葡京|水舞間|大皇宮|grand palace|玉佛寺|臥佛寺|鄭王廟|wat arun|wat pho|wat phra kaew|暹羅天地秀|siam niramit|sea life bangkok|mahanakhon|safari world|ayutthaya|丹嫩莎朵|美功鐵道市場|清邁夜間動物園|大象營|elephant sanctuary|泰拳|muay thai|calypso|濱海灣花園|gardens by the bay|marina bay sands skypark|night safari|river wonders|s e a aquarium|singapore flyer|雙子塔|petronas towers|黑風洞|batu caves|雲頂|genting|吳哥窟|angkor wat|下龍灣|ha long|halong bay|巴拿山|ba na hills|會安|美山聖地|長城|兵馬俑|外灘|東方明珠|艾菲爾|凡爾賽|versailles|奧賽|聖母院|big ben|london eye|倫敦眼|british museum|tower of london|西敏寺|溫莎城堡|colosseum|競技場|梵蒂岡|vatican|烏菲茲|uffizi|比薩斜塔|聖家堂|sagrada familia|奎爾公園|park guell|阿爾罕布拉|alhambra|新天鵝堡|neuschwanstein|少女峰|jungfrau|鐵力士|titlis|馬特洪|statue of liberty|自由女神|帝國大廈|empire state|top of the rock|metropolitan museum|moma|golden gate|金門大橋|alcatraz|grand canyon|大峽谷|yosemite|優勝美地|yellowstone|黃石|sydney opera|大堡礁|great barrier reef|米佛峽灣|milford sound|hobbiton|極光團"
    ],
    shopping: [
      // 超商、超市、量販
      "family mart|hilife|ok mart|ミニストップ|ministop|セブン|デイリーヤマザキ|gs25|emart24|コストコ|頂好|citysuper|mia c bon|jasons|lopia|ロピア|樂比亞|裕毛屋|楓康|棉花田|里仁|喜互惠|台灣楓康|seiyu|マルエツ|サミット|オーケーストア|まいばすけっと|ダイエー|イズミヤ|サニー|サンリブ|ハローデイ|バロー|e mart|홈플러스|homeplus|롯데마트|하나로마트|노브랜드|no brand|tops market|tops|lotus s|makro|villa market|gourmet market|foodland|maxvalu|fairprice|ntuc|cold storage|sheng siong|giant hypermarket|don don donki|百佳|惠康|wellcome|parknshop|759阿信屋|優品360|trader joe s|safeway|kroger|publix|waitrose|marks and spencer|monoprix|franprix|mercadona|migros|盒馬|永輝|大統|winmart|co opmart",
      // 藥妝、美妝
      "美華泰|matsumoto kiyoshi|ウエルシア|welcia|sun drug|コスモス薬品|ドラッグコスモス|ダイコクドラッグ|daikoku drug|クリエイト|キリン堂|ドラッグイレブン|os drug|don quijote|donkihote|mega donki|olive young|chicor|innisfree|laneige|sulwhasoo|etude|missha|nature republic|the face shop|絲芙蘭|ulta|body shop|lush|aesop|jo malone|l occitane|歐舒丹|kiehl s|契爾氏|shiseido|資生堂|sk ii|skii|kose|kanebo|cezanne|canmake|kate tokyo|elixir cosmetics|mac cosmetics|nars|dior|chanel|ysl|lancome|estee lauder|雅詩蘭黛|clinique|cerave|la roche posay|理膚寶水|薇姿|vichy|dhc|fancl|sasa|莎莎|卓悅|bonjour cosmetics",
      // 百貨、商場
      "遠百|bellavita|eslite|漢神|漢神巨蛋|統一時代|京站|大遠百|環球購物|夢時代|秀泰生活|mitsui outlet|gloria outlets|禮客|大江購物|美麗華|att 4 fun|明曜|老虎城|勤美|takashimaya|isetan|mitsukoshi|daimaru|matsuzakaya|hankyu department|tokyu hands|atre|0101|marui|ルクア|lucua|grand front|グランフロント|なんばパークス|namba parks|なんばcity|ラゾーナ|premium outlets|プレミアムアウトレット|canal city|キャナルシティ|天神地下街|solaria|amu plaza|アミュプラザ|sunshine city|サンシャインシティ|aqua city|diver city|ダイバーシティ|ginza six|东急plaza|東急プラザ|hyundai department|the hyundai|lotte department|신세계|ak plaza|starfield|스타필드|東大門|南大門|dongdaemun|namdaemun|doota|明洞地下街|siam paragon|central world|centralworld|terminal 21|iconsiam|platinum fashion mall|emquartier|emsphere|mbk|chatuchak|洽圖洽|jj market|asiatique|suvarnabhumi duty free|king power|ion orchard|vivocity|jewel changi|mustafa|harbour city|海港城|時代廣場購物|朗豪坊|k11|女人街|廟街|macy s|nordstrom|bloomingdale|saks|harrods|哈洛德|selfridges|galeries lafayette|老佛爺|printemps|primark|kadewe|everrich|lotte duty free|shilla duty free",
      // 服飾、運動、精品
      "優衣庫|lativ|h and m|bershka|pull and bear|stradivarius|mango服飾|無印|global work|lowrys farm|niko and|studio clip|earth music|right on|ライトオン|しまむら|思夢樂|shimamura|ワークマン|workman|wego|spao|8seconds|topten|탑텐|musinsa|무신사|stylenanda|ader error|gentle monster|zozotown|beams|united arrows|ships|urban research|a bathing ape|bape|neighborhood|stussy|supreme|carhartt|dickies|levis|levi s|old navy|abercrombie|hollister|forever 21|urban outfitters|uniqlo u|愛迪達|耐吉|asics|亞瑟士|mizuno|美津濃|under armour|converse|vans|skechers|crocs|birkenstock|勃肯|dr martens|馬汀大夫|onitsuka|鬼塚虎|abc mart|abcマート|foot locker|迪卡儂|mont bell|montbell|the north face|north face|patagonia|arcteryx|始祖鳥|columbia sportswear|snow peak|歐都納|atunas|louis vuitton|lv包|gucci|prada|hermes|愛馬仕|celine|loewe|burberry|balenciaga|bottega|miu miu|coach包|michael kors|kate spade|tory burch|longchamp|marc jacobs|issey miyake|三宅一生|bao bao|porter包|anello|samsonite|新秀麗|rimowa|agnes b|charles keith|charles and keith|cartier|tiffany|pandora|swarovski|施華洛世奇|4℃|casio|卡西歐|g shock|seiko|citizen watch|swatch|得恩堂|華歌爾|曼黛瑪蓮|蕾黛絲",
      // 家居、電器、書、玩具、動漫、網購
      "イケア|ニトリ|hola|特力和樂|b and q|three coins|3coins|スリーコインズ|flying tiger|miniso|名創優品|光南|勝立|金興發|振宇五金|cainz|カインズ|コーナン|ホームセンター|順發|良興|原價屋|欣亞|biccamera|友都八喜|ヨドバシ|yamada denki|ジョーシン|ノジマ|ケーズデンキ|laox|hi mart|apple直營店|studio a|小米之家|小米|dyson|戴森|panasonic|philips|飛利浦|墊腳石|讀冊|kinokuniya|book off|bookoff|ブックオフ|ハードオフ|tsutaya|ジュンク堂|丸善|교보문고|yes24|알라딘|虎之穴|とらのあな|melonbooks|メロンブックス|mandarake|駿河屋|surugaya|らしんばん|gamers|ゲーマーズ|cospa|コスパ|木棉花|無限融合|jump shop|ジャンプショップ|one piece store|pokemon center|寶可夢中心|ポケモンセンター|nintendo tokyo|nintendo osaka|kirby cafe store|sanrio store|サンリオ|kiddy land|キデイランド|yamashiroya|lego store|toys r us|toysrus|トイザらス|figuarts|good smile|グッスマ|popmart|line friends|kakao friends|카카오프렌즈|artbox|아트박스|butter shop|pchome24h|露天|yahoo購物|yahoo拍賣|アマゾン|亞馬遜|mercari|メルカリ|煤爐|taobao|天貓|拼多多|京東|1688|coupang|酷澎|쿠팡|gmarket|naver store|11번가|iherb|ebay|etsy|temu|shein|aliexpress|lazada|tiki vn|udn買東西|東森購物|松果購物|pinkoi|friday購物|旋轉拍賣|carousell",
      // 名產
      "新東陽|郭元益|佳德|微熱山丘|sunnyhills|犁記|太陽堂|裕珍馨|舊振南|乖乖|孔雀餅乾|奇華餅家|榮華餅家|鉅記|咀香園|珍妮曲奇|jenny bakery|高崗屋|石村鋪|御菓子御殿|福砂屋|文明堂|二鶴堂|如水庵|福太郎|山口油屋|yamaya|ふくや|めんべい"
    ],
    medical: [
      "長庚|馬偕|三總|北醫附醫|中國附醫|中山附醫|彰基|高醫|衛福部|丁丁藥局|丁丁連鎖藥局|杏一|啄木鳥藥局|躍獅|維康藥局|維康|佑全|佑全藥局|長青藥局|健康人生藥局|合利他命|若元錠|表飛鳴|百保能|パブロン|ロキソニン|loxonin|バファリン|bufferin|キャベジン|サロンパス|休足時間|斯斯|伏冒|善存|挺立|白蘭氏|老協珍|cvs|cvs pharmacy|walgreens|rite aid|boots pharmacy|guardian|advil"
    ],
    network: [
      "hinet|ubigi|nomad esim|saily|klook esim|kkday esim|horoyoi wifi|wiho|iwifi|globalwifi|global wifi|kddi|uq mobile|ワイモバイル|rakuten mobile|iijmio|iij|mineo|sk telecom|lg u+|truemove|true move|maxis|celcom|digi sim|csl|3hk|china mobile|中國移動|中國聯通|viettel|mobifone|at and t|orange holiday|giffgaff|telstra|optus|skype"
    ],
    bills: [
      "台灣電力|台水|北水處|凱擘|凱擘大寬頻|大豐有線|台固|中嘉|國泰人壽|富邦產險|國泰產險|新安東京|明台產險|旺旺友聯|全球人壽|南山人壽|台灣人壽|東京電力|東京ガス|大阪ガス|関西電力|nhk|myvideo|catchplay|hami video|iqiyi|bilibili|b站|line tv|twitch|crunchyroll|巴哈姆特|hulu|u next|unext|abema|dazn|tving|티빙|웨이브|wavve|coupang play|melon premium|viu|icloud+|onedrive|creative cloud|openai|claude pro|claude ai|gemini advanced|github copilot|figma|1password|nordvpn|expressvpn|surfshark|nintendo switch online|playstation plus|ps plus|apple one|duolingo|line premium|telegram premium|discord nitro|patreon|vocus|潔客幫"
    ],
    general: [
      "黑貓|黑貓宅急便|宅急便|宅配通|新竹物流|順豐|順豐速運|郵局|中華郵政|dhl|fedex|ups快遞|佐川|佐川急便|ヤマト|ヤマト運輸|ゆうパック|日本郵便|우체국|cj대한통운|ecbo cloak|bounce luggage|曼都|小林髮廊|quick cut|qbhouse|qb house|速剪|外交部|領事局|監理站|戶政|地政|western union|wise轉帳|paypal|7bank|セブン銀行"
    ]
  }
};
