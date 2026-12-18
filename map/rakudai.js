/* Local schematic coordinates share the 1000 × 700 viewBox of each atlas plate. */
(() => {
  const assets = "assets/atlas/rakudai/";
  const campusCover = assets + "hagun-campus-hero.webp";
  const osakaCover = assets + "osaka-cover.svg";
  const categories = { facility: "设施", battle: "赛场与战斗", story: "剧情", nature: "自然" };
  const regions = new Map(RAKUDAI_WORLD_DATA.groups.flatMap(group =>
    group.clusters.map(cluster => [cluster.id, cluster.title])
  ));

  const placement = {
    hagun_main: [510, 337, "破军学园本部"],
    hagun_arena_1: [740, 181, "第一训练场"],
    hagun_arena_4: [261, 359, "第四训练场"],
    hagun_arena_6: [455, 144, "第六训练场"],
    hagun_student_council: [699, 285, "学生会本部"],
    hagun_director_office: [505, 256, "理事长室"],
    hagun_dorm_1: [331, 438, "第一宿舍"],
    hagun_dorm_2: [246, 249, "第二宿舍"],
    hagun_gate: [538, 434, "校门广场"],
    hagun_slope: [628, 507, "长坡道"],
    hagun_station: [733, 592, "学园站"],
    hagun_trail: [219, 128, "后山步道"],
    old_ayatsuji_dojo: [295, 429, "绫辻道场"],
    family_restaurant: [480, 473, "家庭餐厅"],
    shopping_mall: [512, 285, "多摩购物中心"],
    shishido_hospital: [308, 533, "宍户医院"],
    shinjuku_league_hq: [708, 356, "联盟日本分部"],
    shinjuku_underground_colosseum: [761, 270, "地下斗技场"],
    akihabara_street: [875, 231, "秋叶原"],
    okutama_camp: [164, 137, "奥多摩集训场"],
    storm_shelter_cabin: [212, 203, "避难木屋"],
    nene_gravity_crater: [292, 252, "重力特训坑"]
  };

  const places = RAKUDAI_WORLD_DATA.places.map(place => {
    const [x, y, shortName] = placement[place.id];
    const filename = place.thumb.split("/").pop().replace("hagun_campus_hero", "hagun-campus-hero").replace(".jpg", ".webp");
    const image = assets + filename;
    return {
      ...place, x, y, shortName, region: regions.get(place.clusterId), category: categories[place.type],
      summary: place.shortDesc, thumb: image, image,
      source: place.id === "hagun_main" ? "旧地图馆藏 · 校园示意图" : "旧地图馆藏 · 小说插画"
    };
  });

  const gateway = {
    ...places.find(place => place.id === "hagun_main"),
    id: "hagun_campus_overview", name: "破军学园", shortName: "破军学园", targetMap: "campus", x: 385, y: 362
  };

  // The Osaka group in data.js supplied IDs only. Chapter references describe the
  // story locations. Their positions and links on this page are illustrative.
  const osakaPlaces = [
    {
      id: "wangan_dome", name: "大阪湾岸巨蛋", x: 376, y: 356, shortName: "湾岸巨蛋", type: "battle",
      tag: "七星剑武祭", bookRef: "第5卷 第一章、第三章", characters: ["黑铁一辉", "诸星雄大"],
      summary: "远离大阪市中心的海埔新生地，空置的楼群在开幕前迎来摊贩与观众。巨蛋是七星剑武祭的主赛场。",
      image: osakaCover, source: "地图原创绘图 · 巨蛋外观想象"
    },
    {
      id: "wangan_station", name: "会场附近车站", x: 500, y: 410, type: "facility", tag: "湾岸交通",
      bookRef: "第5卷 第二章", characters: ["黑铁一辉", "黑铁珠雫", "有栖院凪", "诸星雄大"],
      summary: "从会场附近的车站上车，一行人坐了十分钟电车，前往诸星熟悉的大阪街区。图中车站位置为示意。"
    },
    {
      id: "athlete_hotel", name: "选手旅馆", x: 288, y: 275, type: "story", tag: "赛前晚宴",
      bookRef: "第5卷 第一章", characters: ["黑铁一辉", "黑铁珠雫"],
      summary: "大会为提前抵达的参赛选手准备了房间。开幕前两天，营运委员会在旅馆顶楼的会客厅举办自助晚宴。"
    },
    {
      id: "capsule_center", name: "〈转生之棺〉救护点", shortName: "再生槽", x: 303, y: 432, type: "facility", tag: "医疗",
      bookRef: "第5卷 第一章", characters: ["莎拉·布拉德莉莉", "夏洛特·科黛"],
      summary: "莎拉受伤后，夏洛特奉命送她前往〈转生之棺〉。地图用一个救护点标记这段情节，具体楼址待考。"
    },
    {
      id: "operation_office", name: "巨蛋管理室", x: 457, y: 291, type: "facility", tag: "赛事运营",
      bookRef: "第8卷 第十一章", characters: ["新宫寺黑乃"],
      summary: "从战圈退到幕后，选手通道与管理室将赛场内外连在一起。图钉单独标出巨蛋内的管理室，方便选取。"
    },
    {
      id: "dotonbori_food", name: "道顿堀 · 御好烧店「一等星」", shortName: "一等星", x: 785, y: 380, type: "story",
      tag: "诸星家的店", bookRef: "第5卷 第二章", characters: ["诸星雄大", "黑铁一辉", "黑铁珠雫", "有栖院凪"],
      summary: "商店街里的两层木造民家挂着红色暖帘。诸星带一辉、珠雫和有栖院来到自家的御好烧店。"
    },
    {
      id: "shin_osaka_station", name: "新大阪站", x: 758, y: 126, type: "facility", tag: "交通参照",
      bookRef: "旧地图大阪交通索引", summary: "大阪市区的新干线换乘站。作为广域交通参照收录，站位以示意图呈现。"
    },
    {
      id: "bukyoku_hq", name: "武曲学园", x: 822, y: 239, type: "facility", tag: "校址示意",
      bookRef: "第5卷 第一章（参赛代表）", characters: ["诸星雄大", "城之崎白夜", "浅木椛"],
      summary: "诸星雄大、城之崎白夜与浅木椛代表武曲参赛。地图沿用关西赛区的学园索引，此点不对应确证校址。"
    }
  ].map(place => {
    const cluster = RAKUDAI_WORLD_DATA.groups.find(group => group.id === "osaka_group")
      .clusters.find(item => item.placeIds.includes(place.id));
    return {
      shortName: place.name, ...place, clusterId: cluster.id, region: cluster.title,
      category: categories[place.type], characters: place.characters || [], thumb: place.image
    };
  });

  window.RAKUDAI_MAPS = {
    tokyo: {
      title: "东京 · 关东广域", image: assets + "tokyo.svg", cover: campusCover,
      places: [gateway, ...places.filter(place => place.clusterId !== "hagun_cluster")]
    },
    campus: {
      title: "东京 · 破军校内", image: assets + "campus.svg", cover: campusCover,
      places: places.filter(place => place.clusterId === "hagun_cluster")
    },
    osaka: {
      title: "大阪 · 七星剑武祭", image: assets + "osaka.svg", cover: osakaCover, places: osakaPlaces
    }
  };
})();
