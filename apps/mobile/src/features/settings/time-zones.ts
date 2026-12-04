import { fold } from '@/i18n/text';
import { offsetLabel, safeTimeZone } from '@/ui/date';

/**
 * The IANA time zones, by region (Hermes cannot list them itself). The
 * same names as `Intl.supportedValuesOf('timeZone')`, without the research
 * stations.
 */
const ZONES = {
    Africa: 'Abidjan Accra Addis_Ababa Algiers Asmera Bamako Bangui Banjul Bissau Blantyre Brazzaville Bujumbura Cairo Casablanca Ceuta Conakry Dakar Dar_es_Salaam Djibouti Douala El_Aaiun Freetown Gaborone Harare Johannesburg Juba Kampala Khartoum Kigali Kinshasa Lagos Libreville Lome Luanda Lubumbashi Lusaka Malabo Maputo Maseru Mbabane Mogadishu Monrovia Nairobi Ndjamena Niamey Nouakchott Ouagadougou Porto-Novo Sao_Tome Tripoli Tunis Windhoek',
    America:
        'Adak Anchorage Anguilla Antigua Araguaina Argentina/La_Rioja Argentina/Rio_Gallegos Argentina/Salta Argentina/San_Juan Argentina/San_Luis Argentina/Tucuman Argentina/Ushuaia Aruba Asuncion Bahia Bahia_Banderas Barbados Belem Belize Blanc-Sablon Boa_Vista Bogota Boise Buenos_Aires Cambridge_Bay Campo_Grande Cancun Caracas Catamarca Cayenne Cayman Chicago Chihuahua Ciudad_Juarez Coral_Harbour Cordoba Costa_Rica Coyhaique Creston Cuiaba Curacao Danmarkshavn Dawson Dawson_Creek Denver Detroit Dominica Edmonton Eirunepe El_Salvador Fort_Nelson Fortaleza Glace_Bay Godthab Goose_Bay Grand_Turk Grenada Guadeloupe Guatemala Guayaquil Guyana Halifax Havana Hermosillo Indiana/Knox Indiana/Marengo Indiana/Petersburg Indiana/Tell_City Indiana/Vevay Indiana/Vincennes Indiana/Winamac Indianapolis Inuvik Iqaluit Jamaica Jujuy Juneau Kentucky/Monticello Kralendijk La_Paz Lima Los_Angeles Louisville Lower_Princes Maceio Managua Manaus Marigot Martinique Matamoros Mazatlan Mendoza Menominee Merida Metlakatla Mexico_City Miquelon Moncton Monterrey Montevideo Montserrat Nassau New_York Nome Noronha North_Dakota/Beulah North_Dakota/Center North_Dakota/New_Salem Ojinaga Panama Paramaribo Phoenix Port-au-Prince Port_of_Spain Porto_Velho Puerto_Rico Punta_Arenas Rankin_Inlet Recife Regina Resolute Rio_Branco Santarem Santiago Santo_Domingo Sao_Paulo Scoresbysund Sitka St_Barthelemy St_Johns St_Kitts St_Lucia St_Thomas St_Vincent Swift_Current Tegucigalpa Thule Tijuana Toronto Tortola Vancouver Whitehorse Winnipeg Yakutat',
    Asia: 'Aden Almaty Amman Anadyr Aqtau Aqtobe Ashgabat Atyrau Baghdad Bahrain Baku Bangkok Barnaul Beirut Bishkek Brunei Calcutta Chita Colombo Damascus Dhaka Dili Dubai Dushanbe Famagusta Gaza Hebron Hong_Kong Hovd Irkutsk Jakarta Jayapura Jerusalem Kabul Kamchatka Karachi Katmandu Khandyga Krasnoyarsk Kuala_Lumpur Kuching Kuwait Macau Magadan Makassar Manila Muscat Nicosia Novokuznetsk Novosibirsk Omsk Oral Phnom_Penh Pontianak Pyongyang Qatar Qostanay Qyzylorda Rangoon Riyadh Saigon Sakhalin Samarkand Seoul Shanghai Singapore Srednekolymsk Taipei Tashkent Tbilisi Tehran Thimphu Tokyo Tomsk Ulaanbaatar Urumqi Ust-Nera Vientiane Vladivostok Yakutsk Yekaterinburg Yerevan',
    Atlantic:
        'Azores Bermuda Canary Cape_Verde Faeroe Madeira Reykjavik South_Georgia St_Helena Stanley',
    Australia:
        'Adelaide Brisbane Broken_Hill Darwin Eucla Hobart Lindeman Lord_Howe Melbourne Perth Sydney',
    Europe: 'Amsterdam Andorra Astrakhan Athens Belgrade Berlin Bratislava Brussels Bucharest Budapest Busingen Chisinau Copenhagen Dublin Gibraltar Guernsey Helsinki Isle_of_Man Istanbul Jersey Kaliningrad Kiev Kirov Lisbon Ljubljana London Luxembourg Madrid Malta Mariehamn Minsk Monaco Moscow Oslo Paris Podgorica Prague Riga Rome Samara San_Marino Sarajevo Saratov Simferopol Skopje Sofia Stockholm Tallinn Tirane Ulyanovsk Vaduz Vatican Vienna Vilnius Volgograd Warsaw Zagreb Zurich',
    Indian: 'Antananarivo Chagos Christmas Cocos Comoro Kerguelen Mahe Maldives Mauritius Mayotte Reunion',
    Pacific:
        'Apia Auckland Bougainville Chatham Easter Efate Enderbury Fakaofo Fiji Funafuti Galapagos Gambier Guadalcanal Guam Honolulu Kiritimati Kosrae Kwajalein Majuro Marquesas Midway Nauru Niue Norfolk Noumea Pago_Pago Palau Pitcairn Ponape Port_Moresby Rarotonga Saipan Tahiti Tarawa Tongatapu Truk Wake Wallis',
};

export type ZoneRegion = keyof typeof ZONES;

export const ZONE_REGIONS = Object.keys(ZONES) as ZoneRegion[];

const ALL = ZONE_REGIONS.flatMap((r) =>
    ZONES[r].split(' ').map((c) => `${r}/${c}`),
);

/** Cities whose name in the zone database is out of date. */
const RENAMED: Record<string, string> = {
    Calcutta: 'Kolkata',
    Saigon: 'Ho Chi Minh',
    Rangoon: 'Yangon',
    Katmandu: 'Kathmandu',
    Kiev: 'Kyiv',
    Godthab: 'Nuuk',
    Faeroe: 'Faroe',
    Asmera: 'Asmara',
};

/**
 * What people also type for a zone: the city in the app's languages and
 * the country, for the places most accounts are in.
 */
const ALSO: Record<string, string> = {
    'Europe/Istanbul': 'İstanbul Türkiye Turkey Ankara İzmir Turquie Türkei',
    'Europe/London':
        'Londra Londres United Kingdom England Birleşik Krallık İngiltere UK',
    'Europe/Berlin': 'Berlino Deutschland Germany Almanya Allemagne München',
    'Europe/Paris': 'Parigi France Fransa Frankreich Francia',
    'Europe/Rome': 'Roma Rom Italia Italy İtalya Italien Milano',
    'Europe/Madrid': 'España Spain İspanya Spanien Espagne Barcelona',
    'Europe/Vienna': 'Wien Viyana Vienne Österreich Austria Avusturya',
    'Europe/Zurich': 'Zürich Schweiz Switzerland İsviçre Suisse Svizzera',
    'Europe/Amsterdam': 'Nederland Netherlands Hollanda Niederlande',
    'Europe/Brussels': 'Brüksel Bruxelles Brüssel Belgium Belçika',
    'Europe/Athens': 'Atina Athen Athènes Atene Greece Yunanistan',
    'Europe/Moscow': 'Moskova Moskau Moscou Mosca Moscú Russia Rusya',
    'Europe/Warsaw': 'Varşova Warschau Varsovie Varsavia Poland Polonya',
    'Europe/Lisbon': 'Lizbon Lissabon Lisbonne Lisbona Portugal Portekiz',
    'Europe/Bucharest': 'Bükreş Bukarest Bucarest Romania Romanya',
    'Europe/Kiev': 'Kyiv Kiew Ukraine Ukrayna',
    'Asia/Nicosia': 'Lefkoşa Cyprus Kıbrıs Zypern Chypre Cipro',
    'Asia/Baku': 'Bakü Azerbaijan Azerbaycan',
    'Asia/Dubai': 'UAE Emirates Birleşik Arap Emirlikleri Abu Dhabi',
    'Asia/Riyadh': 'Riyad Saudi Arabia Suudi Arabistan',
    'Asia/Calcutta': 'India Hindistan Indien Inde Mumbai Delhi',
    'Asia/Shanghai': 'China Çin Beijing Pekin Peking',
    'Asia/Tokyo': 'Japan Japonya Tokio',
    'America/New_York': 'USA ABD United States Washington Miami Boston',
    'America/Chicago': 'USA ABD United States Texas Houston Dallas',
    'America/Los_Angeles': 'USA ABD United States California San Francisco',
    'America/Sao_Paulo': 'Brazil Brezilya Brasil',
    'America/Mexico_City': 'México Meksika Mexique Messico',
};

/** "Ho Chi Minh", "Buenos Aires": the city a zone is named after. */
export function zoneCity(zone: string, locale = 'en'): string {
    const last = zone.slice(zone.lastIndexOf('/') + 1);
    if (zone === 'Europe/Istanbul' && locale === 'tr') return 'İstanbul';
    return RENAMED[last] ?? last.replace(/_/g, ' ');
}

/** The zones of a region by city. */
export function zonesIn(region: ZoneRegion, locale: string): string[] {
    return ZONES[region]
        .split(' ')
        .map((c) => `${region}/${c}`)
        .sort((a, b) =>
            zoneCity(a, locale).localeCompare(zoneCity(b, locale), locale),
        );
}

/**
 * Zones whose city, country or offset ("+3", "GMT+3") fits the words, the
 * ones that start with them first.
 */
export function searchZones(
    query: string,
    locale: string,
    now = new Date(),
): string[] {
    const q = fold(query.trim()).replace(/\s+/g, ' ');
    if (!q) return [];
    const offset = /^(?:gmt|utc)?\s?([+\-−]\d{1,2}(?::\d{2})?)$/.exec(q);
    if (offset) {
        const want = `GMT${offset[1]!.replace('-', '−')}`;
        return ALL.filter(
            (z) => safeTimeZone(z) === z && offsetLabel(now, z) === want,
        );
    }
    const starts: string[] = [];
    const has: string[] = [];
    for (const z of ALL) {
        const words = fold(
            `${zoneCity(z, locale)} ${z.replace(/[_/]/g, ' ')} ${ALSO[z] ?? ''}`,
        );
        if (words.startsWith(q) || words.includes(` ${q}`)) starts.push(z);
        else if (words.includes(q)) has.push(z);
    }
    // A place people name before one that only shares letters.
    const known = (z: string) => (ALSO[z] ? 0 : 1);
    return [...starts.sort((a, b) => known(a) - known(b)), ...has];
}
