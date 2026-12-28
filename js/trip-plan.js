/**
 * js/trip-plan.js — 后台「研学成本」用的细化行程(只在 admin.html 里加载,线路页不显示)
 *  键 = 线路编号。仓库是公开的:这里只写行程和餐标,不要写报价、姓名和联系方式。
 *  days :theme 主题,lines 时间与安排,backup 备用,check 出发前要确认的事,stay 没有住宿那天的说明
 *  items:要落实的事和费用。key 不能改(用它认出"这条已经在清单里");match 用来认出 key 出现之前录入的同一件事
 */
(function () {
  var MEAL = 1500;   // 餐标:日元 / 人 / 餐
  function meal(day, m, note) { return { key: 'd' + day + '-' + m, category: 'meal', day: day, meal: m, title: '团餐(餐厅待定)', currency: 'JPY', calc: 'each', price_adult: MEAL, price_child: MEAL, with_leader: 'yes', note: note || '' }; }
  function hotelBreakfast(day) { return { key: 'd' + day + '-breakfast', category: 'meal', day: day, meal: 'breakfast', title: '酒店内', status: 'none', is_public: 'no', currency: 'JPY', calc: 'each', price_adult: 0, price_child: 0, with_leader: 'yes', note: '按含在房费里计算,订房时确认' }; }
  function car(day, title, note) { return { key: 'd' + day + '-car', category: 'transfer', day: day, title: title, note: note || '' }; }

  window.TRIP_PLAN = {
    R101: {
      days: [
        { theme: '抵达日',
          lines: ['上午:成都天府机场集合、办理值机,直飞东京(优先羽田机场)。', '落地较早(14:00 前完成出关):', '14:30–16:30 酒店放行李、简单休整', '16:30–18:00 就近轻松小逛,如品川 / 台场海滨,看彩虹桥', '18:30 附近晚餐,返回酒店休息、倒时差', '落地较晚(15:30 后完成出关):', '直接入住酒店、休整;仅在附近简单用餐,不安排外出'],
          backup: '根据实际航班落地及出关时间灵活调整,以休息、倒时差为主,避免长途跋涉',
          check: ['航班还没定:2 月 8 日是周一,先确认天府直飞当天有没有班次、落羽田还是成田'] },
        { theme: '软件企业研学+初中交流+秋叶原',
          lines: ['09:00–11:30 软件企业见学(品川 / 滨松町):企业介绍、产品演示、工程师与孩子互动提问,内容适配中小学生。', '11:30–13:00 就近午餐及休息。', '13:30–15:30 初中交流:校园参观、与日本学生交流互动。', '16:00–18:30 秋叶原:仅安排全年龄向电器、扭蛋、动漫周边门店,预留自由选购时间。', '19:00 返回酒店,晚餐自由安排'],
          backup: '若初中无法接待,改去日本科学未来馆(台场),安排互动展项体验;企业见学需提前确认接待资质、人数及档期',
          check: ['日本科学未来馆闭馆到 2027 年 4 月,备用要换地方,例如科学技术馆(先问当天是否开馆)', '行程写"晚餐自由安排",餐食写含晚餐;费用先按含晚餐算'] },
        { theme: '东京迪士尼陆地乐园',
          lines: ['08:00 酒店早餐后出发前往舞滨(JR 京叶线)。', '09:00 入园,通过官方 App 查看排队时间。', '优先体验小小世界、小熊维尼、小飞象等亲子项目;提前确认巡游观看点位。', '中午在园区内用餐,建议提前手机预约点餐。', '下午根据孩子体力休息、看表演,不强制刷项目。', '傍晚观看花车巡游;如孩子状态允许,可继续观看灯光秀,犯困则提前返程。', '20:00 左右返程,时间可灵活调整'],
          backup: '不安排高强度刷项目;可根据体力提前离园。如安排千叶附近酒店,需另行确认交通及住宿',
          check: ['行程写坐 JR 京叶线,用车写乐园接送,两者定一个'] },
        { theme: '浅草人文+晴空塔 / 博物馆+东大交流',
          lines: ['上午:浅草寺、仲见世通,体验祈福、传统零食和小物件;随后前往晴空塔观景,逛底层卡通商店及儿童体验区。', '下午:上野公园+东京国立博物馆儿童展区。', '傍晚:可安排东京大学参观,并与前沿科学方向的大学生、研究生交流、共进晚餐'],
          backup: '如时间或预约情况不允许,可减少一个景点;东京大学交流及晚餐需提前确认接待人员、场地和档期',
          check: ['东京大学:15 人以上参观要先登记,校内不能停车,中巴要另找上下车的地方', '当天(2 月 11 日)是日本节假日,景点人多,东大师生是否在校要先问', '没有查到东京国立博物馆有"儿童展区"'] },
        { theme: '采购+返程',
          lines: ['上午:池袋 / 银座采购文具、伴手礼。', '根据航班时间,提前 2.5–3.5 小时出发前往机场'],
          backup: '若航班较早,缩减采购时间;若行李较多,可提前安排行李寄送或专车接送', check: [],
          stay: '无住宿;航班、值机及机场交通以最终机票和航司要求为准' }
      ],
      items: [
        { key: 'd1-flight', category: 'flight', day: 1, from_place: '成都天府机场', note: '去程' },
        { key: 'd5-flight', category: 'flight', day: 5, to_place: '成都天府机场', note: '返程' },
        car(1, '接机'), car(2, '包车(28座中巴车)'), car(3, '乐园接送'), car(4, '包车(28座中巴车)', '东京大学校内不能停车'), car(5, '送机'),
        { key: 'hotel', category: 'hotel', day: 1, day_end: 5, title: '东京市区 4 钻酒店(待定)', note: '4 晚' },
        { key: 'd2-company', category: 'company', day: 2, time_start: '09:00', time_end: '11:30', title: '参观企业待定', note: '品川 / 滨松町。提前确认接待资质、人数及档期' },
        { key: 'd2-school', category: 'school', day: 2, time_start: '13:30', time_end: '15:30', title: '参观学校待定', note: '初中交流' },
        { key: 'd4-utokyo', category: 'school', day: 4, title: '东京大学参观与交流', match: /东京大学|东大/, note: '傍晚。提前确认接待人员、场地和档期;15 人以上要先登记' },
        { key: 'd3-disney', category: 'ticket', day: 3, title: '东京迪士尼乐园门票', match: /迪士尼|disney/i, note: '官网分大人、12–17 岁、4–11 岁三档。有 12 岁以上的孩子时另加一条,只勾选那几家' },
        { key: 'd4-skytree', category: 'ticket', day: 4, title: '晴空塔观景门票', match: /晴空塔|skytree/i },
        { key: 'd4-museum', category: 'ticket', day: 4, title: '东京国立博物馆门票', match: /博物馆/ },
        meal(1, 'dinner'), hotelBreakfast(2), meal(2, 'lunch'), meal(2, 'dinner', '行程写的是自由安排,确认是否含餐'), hotelBreakfast(3), hotelBreakfast(4), meal(4, 'lunch'), meal(4, 'dinner', '和东大学生一起吃的话,学生的餐费要另加'), hotelBreakfast(5)
      ]
    }
  };
})();
