/* Display coordinates follow the first volume's diagram. Scene anchors locate the
   gallery within its district, not individual buildings measured from the art. */
window.ASTERISK_MAP = (() => {
  const media = (name) => 'assets/atlas/asterisk-media/' + name + '.webp';
  const aerial = media('aerial');
  const novel = '《学战都市 Asterisk》第 1 卷 · 卷首示意图与第六章';
  const visual = 'TV 动画 · 全岛远景';
  const psv = 'PS Vita《凤华绚烂》· 剧情背景';
  const mobile = '手游《煌めきのステラ》';

  // Source index for the local 六花岛参考/图源清单.csv collection:
  // 01_六花全岛: 01 provides district topology, 02 the shoreline and bridges,
  // 03 the aerial image. 03_动画地点设定: vis05–08 match the four named locations.
  // 02_PSV地点与场景: BG numbers in each caption refer to the original backgrounds.
  // Stage-select 00–07 = sirius, dorm, training, fountain, ruins, ruins-outside,
  // casino, commercial (the thumb- files). Preview images show the menu's camera.
  // 04_停运手游: the pins are cropped from 1.2.1 gvg. The crests are mark_*,
  // the entrance and duel arena are 1.2.1, and bg_courtyard is from 1.1.0.
  function school(id, name, shortName, x, y, summary) {
    return {
      id, name, shortName, x, y, category: '六大学园', summary,
      pin: media('pin-' + id), thumb: media('pin-' + id),
      image: id === 'seido' ? media('seido-campus') : media('crest-' + id),
      imageFit: id === 'seido' ? 'cover' : 'contain',
      source: id === 'seido' ? 'TV 动画 · 星导馆校舍美术板（vis05）' : mobile + ' 1.2.1 · 学园校徽'
    };
  }

  function scene(id, name, parentId, x, y, summary, art) {
    return {
      id, name, parentId, x, y, category: '地点实景', detailOnly: true, summary,
      ...art
    };
  }

  // The game labels the image or battle stage, but gives no position on the island.
  function archive(id, name, summary, art) {
    return { id, name, category: '全岛实景档案', detailOnly: true, unlocated: true, summary, ...art };
  }

  function variants(prefix, hasNight = false) {
    const images = { day: media(prefix + '-day'), dusk: media(prefix + '-dusk') };
    if (hasNight) images.night = media(prefix + '-night');
    return images;
  }

  return {
    title: '水上学园都市 · 六花',
    image: 'assets/atlas/asterisk.svg',
    aerial,
    places: [
      {
        ...school('seido', '星导馆学园', '星导馆', 534, 94,
          '赤莲是星导馆的校徽。学园重视学生自主，在六校中以培养魔女和魔术师闻名。'),
        relatedIds: ['fence']
      },
      school('gallahadworth', '圣嘉莱多瓦思学园', '圣嘉莱多瓦思', 801, 245,
        '以太阳光轮为校徽的骑士学园。校规强调秩序与忠诚，学生原则上不得私下决斗。'),
      school('jielong', '界龙第七学院', '界龙', 766, 501,
        '界龙以四神之首黄龙为徽，在六校中规模最大。习武和修行的东方传统影响着这里的校园生活。'),
      school('arlequint', '阿勒坎特学院', '阿勒坎特', 466, 606,
        '昏枭是智慧女神的使者，也是学院的象征。学生分入研究班与实践班，落星工学成果决定他们在校内的地位。'),
      school('rewolfe', '雷渥夫黑学院', '雷渥夫', 199, 455,
        '交错的两柄剑是雷渥夫的校徽。学园鼓励学生以决斗较量实力，与奉行骑士道的圣嘉莱多瓦思素来不睦。'),
      school('queenvail', '葵恩薇儿女学园', '葵恩薇儿', 234, 199,
        '校徽是无名女神「偶像」。这所女学园规模在六校中最小，入学审查同时考量战斗能力、学力与容貌。'),
      {
        id: 'sirius', name: '天狼星巨蛋', x: 500, y: 350, category: '星武祭主场',
        summary: '综合主舞台位于六花市街正中，可容纳十万名观众。星武祭的冠军战就在这里举行。',
        image: media('sirius-interior'), thumb: media('thumb-sirius'), source: 'TV 动画 · 天狼星巨蛋内部美术板（vis06）'
      },
      {
        id: 'commercial', name: '商业区', x: 474, y: 267, category: '市街区',
        summary: '中央区北侧的主要街道聚集了餐厅和商铺。绫斗和尤莉丝在假日来访时，多数路段只准行人通行。',
        image: media('commercial'), thumb: media('thumb-commercial'), source: psv + ' BG_18 · 招牌商业步行街'
      },
      {
        id: 'central', name: '中央区', x: 412, y: 391, category: '市街区',
        summary: '中央区以地下铁连接各处，辖商业区和行政区，舞台散布其间。图上标在西南侧，沿用卷首插图的题签位置。',
        image: aerial, source: visual + ' · 城区全景'
      },
      {
        id: 'administration', name: '行政区', x: 538, y: 438, category: '市街区',
        summary: '中央区南侧设有治疗院。选手在星武祭中负伤后会送至这里，重症患者可接受能力者治疗。',
        image: aerial, source: visual + ' · 城区全景'
      },
      {
        id: 'residential', name: '周边居住区', x: 669, y: 357, category: '市街区',
        summary: '住宅和港湾环绕着中央市街。乘坐外缘的环状轻轨，可以在住区、港区和六所学园之间往来。',
        image: aerial, source: visual + ' · 城区全景'
      },
      scene('fountain', '星导馆喷泉庭院', 'seido', 523, 105,
        '几何形草坪环绕着圆形喷泉，远处的玻璃幕墙之间悬着全息屏。这里收录了手游早期版本中的完整庭院背景。',
        { image: media('mobile-fountain'), thumb: media('thumb-fountain'), source: mobile + ' 1.1.0 · 喷泉庭院' }),
      scene('entry', '星导馆庭院入口', 'seido', 542, 116,
        '长椅设在门边，从敞开的大门望出去，石板路通往校园庭院。',
        { image: media('mobile-entry'), source: mobile + ' 1.2.1 · 庭院入口' }),
      scene('dorm-men', '星导馆男生宿舍', 'seido', 508, 96,
        '从高处看，宿舍楼围成一个方院，外侧是架空通廊与成列的行道树。图钉示意所在校区。',
        { image: media('dorm-men'), source: 'TV 动画 · 星导馆男生宿舍美术板（vis07）' }),
      scene('dorm-women', '星导馆女生宿舍', 'seido', 552, 85,
        '粉色与白色相间的外墙一直延伸到楼顶。美术板还放大了校门和拱窗，可以对照 PSV 选场图中树梢后面的立面。图钉示意所在校区。',
        { image: media('dorm-women'), thumb: media('thumb-dorm'), source: 'TV 动画 · 星导馆女生宿舍美术板（vis08）' }),
      archive('fence', '校园围栏',
        '从同一段铁栅栏望向红砖校舍。白天可以看清窗外的树冠，黄昏时墙面映上暖光，入夜后部分窗户亮了起来。背景资料未标注校名。',
        { images: variants('fence', true), source: psv + ' BG_02 · 校园围栏' }),
      archive('plaza', '喷泉广场与天际线',
        '广场喷泉与远处楼群同框，可以对照同一视角下的日景与夕景。游戏背景未标注广场地址。',
        { images: variants('plaza'), source: psv + ' BG_08 · 喷泉广场' }),
      archive('glass', '玻璃顶建筑入口',
        '入口上方的玻璃斜顶由外露支柱支撑。日光和暮色在两幅画里映出不同的颜色。游戏背景未注明建筑名称。',
        { images: variants('glass'), source: psv + ' BG_10 · 玻璃顶入口' }),
      archive('avenue', '高楼街口',
        '镜头从街口望向高楼，同一处街景分别留下了日间和黄昏两幅背景。游戏背景未标注街名。',
        { images: variants('avenue'), source: psv + ' BG_13 · 高楼街口' }),
      archive('ruins', '再开发区废楼',
        '施工围栏隔开街道与废楼，墙面裸露，草从混凝土边缘长了出来。两幅室外背景可以对照日照和夕照。',
        { images: variants('ruins'), thumb: media('thumb-ruins-outside'), source: psv + ' BG_16 · 废楼外与施工围栏' }),
      archive('ruin-interior', '废楼内部',
        '天花板垂下外露的线缆，光从尽头的开口照进来。具体楼址未在背景资料中注明。',
        { image: media('ruin-interior'), thumb: media('thumb-ruins'), source: psv + ' BG_17 · 废楼内部' }),
      archive('gazebo', '林间凉亭',
        '方形亭顶落在四根细柱上，四周树荫沿着步道向远处延伸。',
        { image: media('gazebo'), source: psv + ' BG_06 · 林间凉亭' }),
      archive('vending-alley', '自动售货机小巷',
        '窄巷的一侧摆着自动售货机，抬眼就能看见两幢楼之间的亮处。',
        { image: media('vending-alley'), source: psv + ' BG_14 · 自动售货机小巷' }),
      archive('terrace', '露台与步廊',
        '露台座椅和花池沿廊排列，近处的立柱挡住了一部分天光。',
        { image: media('terrace'), source: psv + ' BG_15 · 露台与步廊' }),
      archive('column-hall', '柱廊大厅',
        '低垂的圆灯从柱间一盏盏向远处排开。背景资料仅收录了这处室内视角。',
        { image: media('column-hall'), source: psv + ' BG_19 · 柱廊大厅' }),
      archive('arena-interior', '室内竞技场',
        '蓝色灯带环绕看台，镜头贴近场地中央。背景资料未标注竞技场名称。',
        { image: media('arena-interior'), source: psv + ' BG_11 · 室内竞技场' }),
      archive('duel-stage', '决斗会场',
        '手游中的决斗会场内景。原图未注明具体舞台。',
        { image: media('mobile-arena'), source: mobile + ' 1.2.1 · 决斗会场内部' }),
      archive('training-room', '训练室',
        '训练区地面划出了边线，四周墙面装有灯带。此图是游戏场地选择菜单中使用的原尺寸缩略图。',
        { image: media('thumb-training'), thumb: media('thumb-training'), imageFit: 'native',
          source: 'PS Vita《凤华绚烂》· 场地选择 02 · 200 × 112' }),
      archive('redevelopment-casino', '再开发区赌场',
        '从赌场大厅仰望，柱列围住明亮的圆形天井。此图是游戏场地选择菜单中使用的原尺寸缩略图。',
        { image: media('thumb-casino'), thumb: media('thumb-casino'), imageFit: 'native',
          source: 'PS Vita《凤华绚烂》· 场地选择 06 · 200 × 112' })
    ],
    reference: novel
  };
})();
