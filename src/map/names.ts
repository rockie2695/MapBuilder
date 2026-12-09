import type { AreaKind, CityKind } from './types'
import type { Language } from '../i18n'

/** Name pools for the auto-naming generator, per UI language. */
export interface NamePool {
  city: Record<CityKind, string[]>
  river: string[]
  area: Record<AreaKind, string[]>
}

export const NAME_POOLS: Record<Language, NamePool> = {
  sc: {
    city: {
      city: ['龙京', '铁崖城', '赤岩', '霜门', '白帝城', '云中', '玄铁堡', '落霞'],
      town: ['青禾', '石桥', '柳溪', '半山', '夜郎', '杏花'],
      county: ['临江', '平丘', '安泽', '永宁', '丰乐', '长丰', '兴平', '广阳'],
      port: ['望潮', '帆港', '盐渡', '渔沙', '白港', '浪矶'],
      pass: ['断云关', '雁门', '风陵', '铁门', '石鸦', '虎牢'],
    },
    river: ['墨河', '银流', '霜溪', '赤水', '黑龙河', '清川', '无定河', '落霞津'],
    area: {
      forest: ['黑松林', '青枫谷', '雾杉坳', '古榆林', '白桦幽境'],
      mountain: ['霜脊', '赤岩山脉', '白骨岭', '龙脊', '墨云山'],
      water: ['镜湖', '月潭', '寒漪', '碧落湖'],
      desert: ['枯沙地', '流金漠', '旱谷', '火砂原'],
      grass: ['青草平原', '碧野', '风草原', '绿陇'],
      farm: ['金穗平原', '麦浪野', '青禾屯', '粟原'],
      territory: ['灰烬王国', '北境', '赤旗领', '苍云疆'],
    },
  },
  tc: {
    city: {
      city: ['龍京', '鐵崖城', '赤岩', '霜門', '白帝城', '雲中', '玄鐵堡', '落霞'],
      town: ['青禾', '石橋', '柳溪', '半山', '夜郎', '杏花'],
      county: ['臨江', '平丘', '安澤', '永寧', '豐樂', '長豐', '興平', '廣陽'],
      port: ['望潮', '帆港', '鹽渡', '漁沙', '白港', '浪磯'],
      pass: ['斷雲關', '雁門', '風陵', '鐵門', '石鴉', '虎牢'],
    },
    river: ['墨河', '銀流', '霜溪', '赤水', '黑龍河', '清川', '無定河', '落霞津'],
    area: {
      forest: ['黑松林', '青楓谷', '霧杉坳', '古榆林', '白樺幽境'],
      mountain: ['霜脊', '赤岩山脈', '白骨嶺', '龍脊', '墨雲山'],
      water: ['鏡湖', '月潭', '寒漪', '碧落湖'],
      desert: ['枯沙地', '流金漠', '旱谷', '火砂原'],
      grass: ['青草平原', '碧野', '風草原', '綠隴'],
      farm: ['金穗平原', '麥浪野', '青禾屯', '粟原'],
      territory: ['灰燼王國', '北境', '赤旗領', '蒼雲疆'],
    },
  },
  en: {
    city: {
      city: ['Dragonhold', 'Ironcliff', 'Emberfall', 'Frostgate', 'Pale Spire', 'Cloudharbor', 'Starrent', 'Duskwater'],
      town: ['Greenhollow', 'Stonebridge', 'Willowrun', 'Halfhill', 'Yarrow'],
      county: ['Kingswell', 'Lowford', 'Amberley', 'Netherby', 'Harveston', 'Longmarch', 'Pinehurst', 'Eastmarch'],
      port: ['Tidewatch', 'Sailport', 'Saltcliff', "Fisher's End", 'White Harbor', 'Wavecrag'],
      pass: ['Cloudsnap Pass', 'Wildgoose Gate', 'Windrest', 'Iron Gate', "Rook's Pass", 'Tigerholt'],
    },
    river: ['Inkflow', 'Silverstream', 'Frostbrook', 'Redwater', 'Blackmarch', 'Clearwater', 'Duskfall'],
    area: {
      forest: ['Blackpine Wood', 'Greenmaple Vale', 'Mistspruce Hollow', 'Oldelm', 'Birchwood'],
      mountain: ['Frostspine', 'Redstone Range', 'Whitebone Ridge', 'Dragonspine', 'Inkcloud'],
      water: ['Mirror Lake', 'Moonmere', 'Coldripple', 'Azurefall'],
      desert: ['Dry Sands', 'Goldwaste', 'Dusthollow', 'Embersands'],
      grass: ['Green Plains', 'Bluefield', 'Wind Meadow', 'Greenloam'],
      farm: ['Golden Wheat Plains', 'Wheatfield', 'Greenhollow Farm', 'Millet Fields'],
      territory: ['Ashen Kingdom', 'The North', 'Red Banner Reach', 'Cloudmarch'],
    },
  },
}