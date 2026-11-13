// ==================== 6国数据 ====================
const US_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16" class="flag-icon"><rect width="24" height="16" fill="#B22234"/><rect width="24" height="1.14" y="1.14" fill="#fff"/><rect width="24" height="1.14" y="3.43" fill="#fff"/><rect width="24" height="1.14" y="5.71" fill="#fff"/><rect width="24" height="1.14" y="8" fill="#fff"/><rect width="24" height="1.14" y="10.29" fill="#fff"/><rect width="24" height="1.14" y="12.57" fill="#fff"/><rect width="10.5" height="7.43" fill="#3C3B6E"/></svg>';
const CA_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16" class="flag-icon"><rect width="24" height="16" fill="#fff"/><rect width="6" height="16" fill="red"/><rect width="6" height="16" x="18" fill="red"/><path d="M12 3l1.5 4.5h4.5l-3.5 3 1.5 4.5-4-3-4 3 1.5-4.5-3.5-3h4.5z" fill="red"/></svg>';
const GB_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16" class="flag-icon"><rect width="24" height="16" fill="#012169"/><path d="M0 0l24 16M24 0L0 16" stroke="#fff" stroke-width="3"/><path d="M0 0l24 16M24 0L0 16" stroke="#C8102E" stroke-width="1"/><path d="M12 0v16M0 8h24" stroke="#fff" stroke-width="5"/><path d="M12 0v16M0 8h24" stroke="#C8102E" stroke-width="2.5"/></svg>';
const AU_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16" class="flag-icon"><rect width="24" height="16" fill="#00008B"/><path d="M0 0l12 16M12 0L0 16" stroke="#fff" stroke-width="2"/><path d="M0 0l12 16M12 0L0 16" stroke="#C8102E" stroke-width=".8"/><path d="M6 0v16M0 8h12" stroke="#fff" stroke-width="3"/><path d="M6 0v16M0 8h12" stroke="#C8102E" stroke-width="1.5"/><circle cx="20" cy="5" r="1.2" fill="#fff"/><circle cx="22" cy="11" r="1.2" fill="#fff"/><circle cx="18" cy="13" r="1.2" fill="#fff"/><circle cx="16" cy="7" r="1.2" fill="#fff"/></svg>';
const DE_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16" class="flag-icon"><rect width="24" height="5.33" fill="#000"/><rect width="24" height="5.33" y="5.33" fill="#D00"/><rect width="24" height="5.33" y="10.67" fill="#FFCE00"/></svg>';
const FR_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16" class="flag-icon"><rect width="8" height="16" fill="#002395"/><rect width="8" height="16" x="8" fill="#fff"/><rect width="8" height="16" x="16" fill="#ED2939"/></svg>';
const countryData = {
  us: {
    name: 'United States', nameZh: '美国', flagSvg: US_SVG,
    states: {
      'AL': {full:'Alabama',zh:'阿拉巴马州',cities:['Birmingham','Montgomery','Mobile','Huntsville','Tuscaloosa'],zipPrefixes:['352','361','366','358','354']},
      'AK': {full:'Alaska',zh:'阿拉斯加州',cities:['Anchorage','Fairbanks','Juneau','Sitka','Ketchikan'],zipPrefixes:['995','997','998','998','999']},
      'AZ': {full:'Arizona',zh:'亚利桑那州',cities:['Phoenix','Tucson','Mesa','Chandler','Scottsdale'],zipPrefixes:['850','857','852','852','852']},
      'AR': {full:'Arkansas',zh:'阿肯色州',cities:['Little Rock','Fort Smith','Fayetteville','Springdale','Jonesboro'],zipPrefixes:['722','729','727','727','724']},
      'CA': {full:'California',zh:'加利福尼亚州',cities:['Los Angeles','San Francisco','San Diego','Sacramento','San Jose'],zipPrefixes:['900','941','921','958','951']},
      'CO': {full:'Colorado',zh:'科罗拉多州',cities:['Denver','Colorado Springs','Aurora','Fort Collins','Boulder'],zipPrefixes:['802','809','800','805','803']},
      'CT': {full:'Connecticut',zh:'康涅狄格州',cities:['Bridgeport','New Haven','Hartford','Stamford','Waterbury'],zipPrefixes:['066','065','061','069','067']},
      'DE': {full:'Delaware',zh:'特拉华州',cities:['Wilmington','Dover','Newark','Middletown','Smyrna'],zipPrefixes:['198','199','197','197','199']},
      'DC': {full:'District of Columbia',zh:'华盛顿特区',cities:['Washington'],zipPrefixes:['200']},
      'FL': {full:'Florida',zh:'佛罗里达州',cities:['Miami','Orlando','Tampa','Jacksonville','Tallahassee'],zipPrefixes:['331','328','336','322','323']},
      'GA': {full:'Georgia',zh:'佐治亚州',cities:['Atlanta','Augusta','Savannah','Athens','Macon'],zipPrefixes:['303','309','314','306','312']},
      'HI': {full:'Hawaii',zh:'夏威夷州',cities:['Honolulu','Hilo','Kailua','Kapolei','Pearl City'],zipPrefixes:['968','967','967','967','967']},
      'ID': {full:'Idaho',zh:'爱达荷州',cities:['Boise','Meridian','Nampa','Idaho Falls','Pocatello'],zipPrefixes:['837','836','836','834','832']},
      'IL': {full:'Illinois',zh:'伊利诺伊州',cities:['Chicago','Aurora','Rockford','Joliet','Naperville'],zipPrefixes:['606','605','611','604','605']},
      'IN': {full:'Indiana',zh:'印第安纳州',cities:['Indianapolis','Fort Wayne','Evansville','South Bend','Carmel'],zipPrefixes:['462','468','477','466','460']},
      'IA': {full:'Iowa',zh:'爱荷华州',cities:['Des Moines','Cedar Rapids','Davenport','Sioux City','Iowa City'],zipPrefixes:['503','524','528','511','522']},
      'KS': {full:'Kansas',zh:'堪萨斯州',cities:['Wichita','Overland Park','Kansas City','Olathe','Topeka'],zipPrefixes:['672','662','661','660','666']},
      'KY': {full:'Kentucky',zh:'肯塔基州',cities:['Louisville','Lexington','Bowling Green','Owensboro','Covington'],zipPrefixes:['402','405','421','423','410']},
      'LA': {full:'Louisiana',zh:'路易斯安那州',cities:['New Orleans','Baton Rouge','Shreveport','Lafayette','Lake Charles'],zipPrefixes:['701','708','711','705','706']},
      'ME': {full:'Maine',zh:'缅因州',cities:['Portland','Lewiston','Bangor','South Portland','Auburn'],zipPrefixes:['041','042','044','041','042']},
      'MD': {full:'Maryland',zh:'马里兰州',cities:['Baltimore','Frederick','Rockville','Gaithersburg','Bowie'],zipPrefixes:['212','217','208','208','207']},
      'MA': {full:'Massachusetts',zh:'马萨诸塞州',cities:['Boston','Worcester','Springfield','Cambridge','Lowell'],zipPrefixes:['021','016','011','021','018']},
      'MI': {full:'Michigan',zh:'密歇根州',cities:['Detroit','Grand Rapids','Ann Arbor','Lansing','Flint'],zipPrefixes:['482','495','481','489','485']},
      'MN': {full:'Minnesota',zh:'明尼苏达州',cities:['Minneapolis','Saint Paul','Rochester','Duluth','Bloomington'],zipPrefixes:['554','551','559','558','554']},
      'MS': {full:'Mississippi',zh:'密西西比州',cities:['Jackson','Gulfport','Southaven','Hattiesburg','Biloxi'],zipPrefixes:['392','395','386','394','395']},
      'MO': {full:'Missouri',zh:'密苏里州',cities:['Kansas City','St. Louis','Springfield','Columbia','Independence'],zipPrefixes:['641','631','658','652','640']},
      'MT': {full:'Montana',zh:'蒙大拿州',cities:['Billings','Missoula','Great Falls','Bozeman','Helena'],zipPrefixes:['591','598','594','597','596']},
      'NE': {full:'Nebraska',zh:'内布拉斯加州',cities:['Omaha','Lincoln','Bellevue','Grand Island','Kearney'],zipPrefixes:['681','685','680','688','688']},
      'NV': {full:'Nevada',zh:'内华达州',cities:['Las Vegas','Reno','Henderson','North Las Vegas','Sparks'],zipPrefixes:['891','895','890','890','894']},
      'NH': {full:'New Hampshire',zh:'新罕布什尔州',cities:['Manchester','Nashua','Concord','Derry','Dover'],zipPrefixes:['031','030','033','030','038']},
      'NJ': {full:'New Jersey',zh:'新泽西州',cities:['Newark','Jersey City','Paterson','Elizabeth','Trenton'],zipPrefixes:['071','073','075','072','086']},
      'NM': {full:'New Mexico',zh:'新墨西哥州',cities:['Albuquerque','Las Cruces','Santa Fe','Rio Rancho','Roswell'],zipPrefixes:['871','880','875','871','882']},
      'NY': {full:'New York',zh:'纽约州',cities:['New York City','Buffalo','Rochester','Syracuse','Albany'],zipPrefixes:['100','142','146','132','122']},
      'NC': {full:'North Carolina',zh:'北卡罗来纳州',cities:['Charlotte','Raleigh','Greensboro','Durham','Chapel Hill'],zipPrefixes:['282','276','274','277','275']},
      'ND': {full:'North Dakota',zh:'北达科他州',cities:['Fargo','Bismarck','Grand Forks','Minot','West Fargo'],zipPrefixes:['581','585','582','587','580']},
      'OH': {full:'Ohio',zh:'俄亥俄州',cities:['Columbus','Cleveland','Cincinnati','Toledo','Akron'],zipPrefixes:['432','441','452','436','443']},
      'OK': {full:'Oklahoma',zh:'俄克拉荷马州',cities:['Oklahoma City','Tulsa','Norman','Broken Arrow','Edmond'],zipPrefixes:['731','741','730','740','730']},
      'OR': {full:'Oregon',zh:'俄勒冈州',cities:['Portland','Salem','Eugene','Gresham','Hillsboro'],zipPrefixes:['972','973','974','970','971']},
      'PA': {full:'Pennsylvania',zh:'宾夕法尼亚州',cities:['Philadelphia','Pittsburgh','Allentown','Erie','Reading'],zipPrefixes:['191','152','181','165','196']},
      'RI': {full:'Rhode Island',zh:'罗德岛州',cities:['Providence','Warwick','Cranston','Pawtucket','East Providence'],zipPrefixes:['029','028','029','028','029']},
      'SC': {full:'South Carolina',zh:'南卡罗来纳州',cities:['Charleston','Columbia','North Charleston','Mount Pleasant','Rock Hill'],zipPrefixes:['294','292','294','294','297']},
      'SD': {full:'South Dakota',zh:'南达科他州',cities:['Sioux Falls','Rapid City','Aberdeen','Brookings','Watertown'],zipPrefixes:['571','577','574','570','572']},
      'TN': {full:'Tennessee',zh:'田纳西州',cities:['Nashville','Memphis','Knoxville','Chattanooga','Clarksville'],zipPrefixes:['372','381','379','374','370']},
      'TX': {full:'Texas',zh:'德克萨斯州',cities:['Houston','San Antonio','Dallas','Austin','Fort Worth'],zipPrefixes:['770','782','752','787','761']},
      'UT': {full:'Utah',zh:'犹他州',cities:['Salt Lake City','West Valley City','Provo','West Jordan','Orem'],zipPrefixes:['841','841','846','840','840']},
      'VT': {full:'Vermont',zh:'佛蒙特州',cities:['Burlington','South Burlington','Rutland','Barre','Montpelier'],zipPrefixes:['054','054','057','056','056']},
      'VA': {full:'Virginia',zh:'弗吉尼亚州',cities:['Virginia Beach','Norfolk','Chesapeake','Richmond','Arlington'],zipPrefixes:['234','235','233','232','222']},
      'WA': {full:'Washington',zh:'华盛顿州',cities:['Seattle','Spokane','Tacoma','Vancouver','Bellevue'],zipPrefixes:['981','992','984','986','980']},
      'WV': {full:'West Virginia',zh:'西弗吉尼亚州',cities:['Charleston','Huntington','Morgantown','Parkersburg','Wheeling'],zipPrefixes:['253','257','265','261','260']},
      'WI': {full:'Wisconsin',zh:'威斯康星州',cities:['Milwaukee','Madison','Green Bay','Kenosha','Racine'],zipPrefixes:['532','537','543','531','534']},
      'WY': {full:'Wyoming',zh:'怀俄明州',cities:['Cheyenne','Casper','Laramie','Gillette','Sheridan'],zipPrefixes:['820','826','820','827','828']}
    },
    streets: ['Main St','Oak Ave','Park Rd','Elm St','Washington Blvd','First Ave','Second St','Third Ave','Maple Dr','Cedar Ln','Birch Rd','Pine St','Lake Dr','Hill Rd','Walnut Ave','Sunset Blvd','Broadway','Church St','Market St','Highland Ave'],
    firstName: ['James','John','Robert','Michael','William','David','Richard','Joseph','Mary','Patricia','Jennifer','Linda','Barbara','Elizabeth','Susan','Jessica','Sarah','Karen','Lisa','Nancy','Betty','Ashley','Kimberly','Emily','Donna','Michelle'],
    lastName: ['Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Rodriguez','Martinez','Hernandez','Lopez','Gonzalez','Wilson','Anderson','Thomas','Taylor','Moore','Jackson','Martin','Lee','Perez','Thompson','White','Harris','Sanchez','Clark','Ramirez','Lewis','Robinson'],
    phonePrefix: '+1', areaCodes: ['201','202','212','213','305','310','312','404','415','469','503','512','602','614','702','713','817','858','917'],
    zipPattern: (p)=>p?p+String(Math.floor(Math.random()*100)).padStart(2,'0'):String(Math.floor(10000+Math.random()*90000)),
    countryName: 'United States'
  },
  ca: {
    name: 'Canada', nameZh: '加拿大', flagSvg: CA_SVG,
    states: {
      'ON': {full:'Ontario',zh:'安大略省',cities:['Toronto','Ottawa','Hamilton','London','Windsor'],zipPrefixes:['M5A','K1A','L8P','N6A','N9A']},
      'QC': {full:'Quebec',zh:'魁北克省',cities:['Montreal','Quebec City','Laval','Gatineau','Sherbrooke'],zipPrefixes:['H2X','G1R','H7T','J8X','J1H']},
      'BC': {full:'British Columbia',zh:'不列颠哥伦比亚省',cities:['Vancouver','Victoria','Surrey','Burnaby','Richmond'],zipPrefixes:['V6B','V8W','V3T','V5G','V6X']},
      'AB': {full:'Alberta',zh:'阿尔伯塔省',cities:['Calgary','Edmonton','Red Deer','Lethbridge','Medicine Hat'],zipPrefixes:['T2P','T5J','T4N','T1J','T1A']},
      'MB': {full:'Manitoba',zh:'曼尼托巴省',cities:['Winnipeg','Brandon','Steinbach','Thompson','Portage la Prairie'],zipPrefixes:['R3C','R7A','R5G','R8N','R1N']},
      'SK': {full:'Saskatchewan',zh:'萨斯喀彻温省',cities:['Saskatoon','Regina','Prince Albert','Moose Jaw','Yorkton'],zipPrefixes:['S7K','S4P','S6V','S6H','S3N']},
      'NS': {full:'Nova Scotia',zh:'新斯科舍省',cities:['Halifax','Sydney','Truro','New Glasgow','Glace Bay'],zipPrefixes:['B3J','B1P','B2N','B2H','B1A']},
      'NB': {full:'New Brunswick',zh:'新不伦瑞克省',cities:['Moncton','Saint John','Fredericton','Dieppe','Miramichi'],zipPrefixes:['E1C','E2L','E3B','E1A','E1N']}
    },
    streets: ['Main St','King St','Queen St','Yonge St','Bay St','College St','Dundas St','Bloor St','Front St','Church St'],
    firstName: ['Liam','Noah','Jackson','Lucas','Benjamin','Olivia','Emma','Charlotte','Amelia','Sophia','William','Ethan','James','Alexander','Henry','Mia','Evelyn','Ava','Isabella','Chloe'],
    lastName: ['Smith','Brown','Tremblay','Martin','Roy','Wilson','MacDonald','Gagnon','Johnson','Taylor','Campbell','Anderson','Thompson','Lee','White','Young','Scott','Clark','Walker','Thomas'],
    phonePrefix: '+1', areaCodes: ['416','604','403','514','780','905','613','519','289','647'],
    zipPattern: (p)=>{const L='ABCDEFGHIJKLMNOPQRSTUVWXYZ',D='0123456789';return p?p+' '+D[randInt(0,9)]+L[randInt(0,25)]+D[randInt(0,9)]:L[randInt(0,25)]+D[randInt(0,9)]+L[randInt(0,25)]+' '+D[randInt(0,9)]+L[randInt(0,25)]+D[randInt(0,9)]},
    countryName: 'Canada'
  },
  gb: {
    name: 'United Kingdom', nameZh: '英国', flagSvg: GB_SVG,
    states: {
      'ENG': {full:'England',zh:'英格兰',cities:['London','Manchester','Birmingham','Liverpool','Leeds'],zipPrefixes:['SW','M','B','L','LS']},
      'SCT': {full:'Scotland',zh:'苏格兰',cities:['Edinburgh','Glasgow','Aberdeen','Dundee','Stirling'],zipPrefixes:['EH','G','AB','DD','FK']},
      'WLS': {full:'Wales',zh:'威尔士',cities:['Cardiff','Swansea','Newport','Wrexham','Barry'],zipPrefixes:['CF','SA','NP','LL','CF']},
      'NIR': {full:'Northern Ireland',zh:'北爱尔兰',cities:['Belfast','Derry','Lisburn','Newtownabbey','Bangor'],zipPrefixes:['BT','BT','BT','BT','BT']}
    },
    streets: ['High Street','Church Lane','Victoria Road','Mill Lane','School Lane','The Green','New Road','Manor Road','Park Road','Queens Road'],
    firstName: ['Oliver','George','Harry','Jack','Charlie','Amelia','Olivia','Isla','Emily','Poppy','Arthur','Noah','Leo','Oscar','Muhammad','Ava','Mia','Isabella','Sophie','Lily'],
    lastName: ['Smith','Jones','Taylor','Brown','Williams','Wilson','Johnson','Davies','Robinson','Wright','Thompson','Evans','Walker','White','Roberts','Green','Hall','Wood','Clarke','Jackson'],
    phonePrefix: '+44', areaCodes: ['20','121','161','113','141','151','114','117','131','191'],
    zipPattern: (p)=>{const L='ABCDEFGHIJKLMNOPQRSTUVWXYZ',D='0123456789';return p?p+D[randInt(0,9)]+' '+D[randInt(0,9)]+L[randInt(0,25)]+L[randInt(0,25)]:L[randInt(0,25)]+L[randInt(0,25)]+D[randInt(0,9)]+' '+D[randInt(0,9)]+L[randInt(0,25)]+L[randInt(0,25)]},
    countryName: 'United Kingdom'
  },
  au: {
    name: 'Australia', nameZh: '澳大利亚', flagSvg: AU_SVG,
    states: {
      'NSW': {full:'New South Wales',zh:'新南威尔士州',cities:['Sydney','Newcastle','Wollongong','Maitland','Albury'],zipPrefixes:['2000','2300','2500','2320','2640']},
      'VIC': {full:'Victoria',zh:'维多利亚州',cities:['Melbourne','Geelong','Ballarat','Bendigo','Shepparton'],zipPrefixes:['3000','3220','3350','3550','3630']},
      'QLD': {full:'Queensland',zh:'昆士兰州',cities:['Brisbane','Gold Coast','Townsville','Cairns','Toowoomba'],zipPrefixes:['4000','4217','4810','4870','4350']},
      'WA': {full:'Western Australia',zh:'西澳大利亚州',cities:['Perth','Fremantle','Rockingham','Mandurah','Bunbury'],zipPrefixes:['6000','6160','6168','6210','6230']},
      'SA': {full:'South Australia',zh:'南澳大利亚州',cities:['Adelaide','Mount Gambier','Whyalla','Port Augusta','Port Pirie'],zipPrefixes:['5000','5290','5600','5700','5540']},
      'TAS': {full:'Tasmania',zh:'塔斯马尼亚州',cities:['Hobart','Launceston','Devonport','Burnie','Kingston'],zipPrefixes:['7000','7250','7310','7320','7050']},
      'NT': {full:'Northern Territory',zh:'北领地',cities:['Darwin','Alice Springs','Katherine','Palmerston','Tennant Creek'],zipPrefixes:['0800','0870','0850','0830','0860']},
      'ACT': {full:'Australian Capital Territory',zh:'首都领地',cities:['Canberra','Belconnen','Tuggeranong','Woden','Gungahlin'],zipPrefixes:['2600','2617','2900','2606','2912']}
    },
    streets: ['Collins Street','Bourke Street','Flinders Street','Elizabeth Street','Swanston Street','King Street','Queen Street','George Street','Pitt Street','Market Street'],
    firstName: ['Oliver','Jack','Noah','William','Thomas','Charlotte','Olivia','Amelia','Isla','Mia','James','Lucas','Henry','Ethan','Liam','Ava','Sophie','Grace','Ella','Chloe'],
    lastName: ['Smith','Jones','Brown','Williams','Wilson','Taylor','Johnson','Lee','Anderson','Thompson','Walker','White','Harris','Martin','Ryan','Robinson','Kelly','Thomas','Davis','Clark'],
    phonePrefix: '+61', areaCodes: ['2','3','7','8','4'],
    zipPattern: (p)=>p?p:String(Math.floor(1000+Math.random()*9000)),
    countryName: 'Australia'
  },
  de: {
    name: 'Germany', nameZh: '德国', flagSvg: DE_SVG,
    states: {
      'BY': {full:'Bavaria',zh:'巴伐利亚州',cities:['Munich','Nuremberg','Augsburg','Würzburg','Regensburg'],zipPrefixes:['80','90','86','97','93']},
      'BW': {full:'Baden-Württemberg',zh:'巴登-符腾堡州',cities:['Stuttgart','Mannheim','Karlsruhe','Freiburg','Heidelberg'],zipPrefixes:['70','68','76','79','69']},
      'NW': {full:'North Rhine-Westphalia',zh:'北莱茵-威斯特法伦州',cities:['Cologne','Düsseldorf','Dortmund','Essen','Duisburg'],zipPrefixes:['50','40','44','45','47']},
      'HE': {full:'Hesse',zh:'黑森州',cities:['Frankfurt','Wiesbaden','Kassel','Darmstadt','Offenbach'],zipPrefixes:['60','65','34','64','63']},
      'SN': {full:'Saxony',zh:'萨克森州',cities:['Leipzig','Dresden','Chemnitz','Zwickau','Görlitz'],zipPrefixes:['04','01','09','08','02']},
      'NI': {full:'Lower Saxony',zh:'下萨克森州',cities:['Hanover','Braunschweig','Osnabrück','Oldenburg','Wolfsburg'],zipPrefixes:['30','38','49','26','38']},
      'RP': {full:'Rhineland-Palatinate',zh:'莱茵兰-普法尔茨州',cities:['Mainz','Ludwigshafen','Koblenz','Trier','Kaiserslautern'],zipPrefixes:['55','67','56','54','67']},
      'BE': {full:'Berlin',zh:'柏林',cities:['Berlin'],zipPrefixes:['10']}
    },
    streets: ['Hauptstraße','Bahnhofstraße','Kirchstraße','Gartenstraße','Schulstraße','Mühlenstraße','Dorfstraße','Lindenstraße','Bergstraße','Waldstraße'],
    firstName: ['Maximilian','Paul','Alexander','Felix','Leon','Sophie','Emma','Mia','Hannah','Anna','Lukas','Jonas','Elias','Noah','Ben','Marie','Lena','Emilia','Lina','Lea'],
    lastName: ['Müller','Schmidt','Schneider','Fischer','Weber','Meyer','Wagner','Becker','Hoffmann','Schäfer','Koch','Bauer','Richter','Klein','Wolf','Schröder','Neumann','Schwarz','Zimmermann','Braun'],
    phonePrefix: '+49', areaCodes: ['30','40','69','89','711','221','211','341','511','201'],
    zipPattern: (p)=>p?p+String(Math.floor(Math.random()*1000)).padStart(3,'0'):String(Math.floor(10000+Math.random()*90000)),
    countryName: 'Germany'
  },
  fr: {
    name: 'France', nameZh: '法国', flagSvg: FR_SVG,
    states: {
      'IDF': {full:'Île-de-France',zh:'法兰西岛',cities:['Paris','Boulogne-Billancourt','Saint-Denis','Argenteuil','Montreuil'],zipPrefixes:['75','92','93','95','93']},
      'PAC': {full:'Provence-Alpes-Côte d\'Azur',zh:'普罗旺斯-阿尔卑斯-蓝色海岸',cities:['Marseille','Nice','Toulon','Aix-en-Provence','Antibes'],zipPrefixes:['13','06','83','13','06']},
      'ARA': {full:'Auvergne-Rhône-Alpes',zh:'奥弗涅-罗讷-阿尔卑斯',cities:['Lyon','Grenoble','Saint-Étienne','Villeurbanne','Clermont-Ferrand'],zipPrefixes:['69','38','42','69','63']},
      'NAQ': {full:'Nouvelle-Aquitaine',zh:'新阿基坦',cities:['Bordeaux','Limoges','Poitiers','Pau','La Rochelle'],zipPrefixes:['33','87','86','64','17']},
      'OCC': {full:'Occitanie',zh:'奥克西塔尼',cities:['Toulouse','Montpellier','Nîmes','Perpignan','Béziers'],zipPrefixes:['31','34','30','66','34']},
      'HDF': {full:'Hauts-de-France',zh:'上法兰西',cities:['Lille','Amiens','Roubaix','Tourcoing','Dunkerque'],zipPrefixes:['59','80','59','59','59']},
      'GES': {full:'Grand Est',zh:'大东部',cities:['Strasbourg','Nancy','Metz','Reims','Mulhouse'],zipPrefixes:['67','54','57','51','68']},
      'NOR': {full:'Normandy',zh:'诺曼底',cities:['Rouen','Le Havre','Caen','Cherbourg','Évreux'],zipPrefixes:['76','76','14','50','27']}
    },
    streets: ['Rue de la Paix','Avenue des Champs','Rue Victor Hugo','Place de la République','Boulevard Saint-Germain','Rue de Rivoli','Avenue Montaigne','Rue du Faubourg','Place Vendôme','Rue de la Liberté'],
    firstName: ['Lucas','Gabriel','Louis','Raphaël','Jules','Emma','Jade','Louise','Alice','Chloé','Léo','Adam','Hugo','Arthur','Nathan','Lina','Léa','Manon','Sarah','Camille'],
    lastName: ['Martin','Bernard','Thomas','Petit','Robert','Richard','Durand','Dubois','Moreau','Laurent','Simon','Michel','Lefebvre','Leroy','Roux','David','Bertrand','Morel','Fournier','Girard'],
    phonePrefix: '+33', areaCodes: ['1','4','5','2','3','6','7'],
    zipPattern: (p)=>p?p+String(Math.floor(Math.random()*1000)).padStart(3,'0'):String(Math.floor(10000+Math.random()*90000)),
    countryName: 'France'
  }
};

const emailDomains=['gmail.com','yahoo.com','outlook.com','hotmail.com','icloud.com','aol.com','protonmail.com'];

function rand(arr){return arr[Math.floor(Math.random()*arr.length)]}
function randInt(min,max){return Math.floor(min+Math.random()*(max-min+1))}

let selectedCountry='us';
let selectedState=null;

// ==================== 下拉渲染 ====================
function renderCountrySelect(){
  const drop=document.getElementById('countrySelDrop');
  const label=document.getElementById('countrySelLabel');
  const trigger=document.getElementById('countrySelTrigger');
  const countries=Object.keys(countryData);
  drop.innerHTML=countries.map(c=>{
    const d=countryData[c];
    const text=d.flagSvg+' '+d.nameZh;
    const sel=c===selectedCountry?' sel':'';
    return `<div class="cust-sel-opt${sel}" data-val="${c}">${text}</div>`;
  }).join('');
  const sd=countryData[selectedCountry];
  label.innerHTML=sd.flagSvg+' '+sd.nameZh;
  trigger.onclick=function(e){
    e.stopPropagation();
    const isOpen=drop.classList.contains('open');
    closeAllDropdowns();
    if(!isOpen){drop.classList.add('open');trigger.classList.add('open');}
  };
  drop.querySelectorAll('.cust-sel-opt').forEach(opt=>{
    opt.onclick=function(e){
      e.stopPropagation();
      selectedCountry=this.dataset.val;
      selectedState=null;
      closeAllDropdowns();
      renderCountrySelect();
    };
  });
  renderStateSelect();
}

function closeAllDropdowns(){
  document.querySelectorAll('.cust-sel-drop.open').forEach(d=>d.classList.remove('open'));
  document.querySelectorAll('.cust-sel-trigger.open').forEach(t=>t.classList.remove('open'));
}
document.addEventListener('click',closeAllDropdowns);

function renderStateSelect(){
  const ss=document.getElementById('stateSelect');
  const data=countryData[selectedCountry];
  const states=Object.entries(data.states);
  ss.innerHTML=`
    <option value="">全部 (随机)</option>
    ${states.map(([abbr,s])=>`
      <option value="${abbr}"${selectedState===abbr?' selected':''}>${s.abbr||abbr} - ${s.zh||s.full}</option>
    `).join('')}
  `;
}

function onCountryChange(){}

function onStateChange(){
  selectedState=document.getElementById('stateSelect').value||null;
}

// ==================== 生成地址 ====================
function generateAddress(){
  const data=countryData[selectedCountry];
  const stateKeys=Object.keys(data.states);
  const stKey=selectedState||rand(stateKeys);
  const st=data.states[stKey];
  const cityIdx=randInt(0,st.cities.length-1);
  const city=st.cities[cityIdx];
  const zipPrefix=st.zipPrefixes?st.zipPrefixes[cityIdx]:'';
  const street=randInt(1,9999)+' '+rand(data.streets);
  const zip=data.zipPattern(zipPrefix);
  const firstName=rand(data.firstName);
  const lastName=rand(data.lastName);
  const gender=Math.random()>0.5?'Male':'Female';
  const phone=data.phonePrefix+'-'+rand(data.areaCodes)+'-'+randInt(1000000,9999999);
  const email=firstName.toLowerCase()+'.'+lastName.toLowerCase()+randInt(1,99)+'@'+rand(emailDomains);
  const fullAddr=(()=>{
    const c=selectedCountry;
    if(c==='gb') return street+'\n'+city+'\n'+zip+'\n'+data.countryName;
    if(c==='de'||c==='fr') return street+'\n'+zip+' '+city+'\n'+data.countryName;
    return street+'\n'+city+', '+stKey+' '+zip+'\n'+data.countryName;
  })();
  const stateName=st.full;
  return{firstName,lastName,gender,phone,email,street,city,state:stateName,stateAbbr:stKey,zip,fullAddr,country:data.countryName};
}

function renderResult(addr){
  const fields=[
    {key:'firstName',label:'名'},
    {key:'lastName',label:'姓'},
    {key:'gender',label:'性别'},
    {key:'phone',label:'电话'},
    {key:'email',label:'邮箱'},
    {key:'street',label:'街道'},
    {key:'city',label:'城市'},
    {key:'state',label:'州/省'},
    {key:'zip',label:'邮编'},
    {key:'fullAddr',label:'完整地址'}
  ];
  document.getElementById('resultBody').innerHTML=fields.map(f=>`
    <div class="field-row">
      <span class="field-label">${f.label}</span>
      <span class="field-value">${escapeHtml(f.key==='fullAddr'?addr[f.key]:String(addr[f.key]))}</span>
      <button class="field-copy-btn" onclick="copyField('${f.key}',this)" title="复制">复制</button>
    </div>
  `).join('');
}

function generateOne(){
  window.currentAddress=generateAddress();
  renderResult(window.currentAddress);
  document.getElementById('resultSection').scrollIntoView({behavior:'smooth',block:'start'});
}

// ==================== 复制/保存 ====================
async function copyField(key,btn){
  const text=key==='fullAddr'?window.currentAddress.fullAddr:String(window.currentAddress[key]);
  await copyText(text);
  btn.innerHTML=CHECK_SVG;btn.classList.add('copied');
  setTimeout(()=>{btn.textContent='复制';btn.classList.remove('copied')},1500);
  showToast('已复制！');
}

async function copyAll(){
  if(!window.currentAddress){showToast('请先生成地址');return}
  const addr=window.currentAddress;
  const text=addr.firstName+' '+addr.lastName+'\n'+addr.phone+'\n'+addr.email+'\n'+addr.fullAddr;
  await copyText(text);
  const btn=document.getElementById('copyAllBtn');
  btn.innerHTML=CHECK_SVG;btn.classList.add('copied');
  setTimeout(()=>{btn.textContent='复制全部';btn.classList.remove('copied')},1500);
  showToast('已复制！');
}

function saveAddress(){
  if(!window.currentAddress){showToast('请先生成地址');return}
  const saved=JSON.parse(localStorage.getItem('saved_addresses')||'[]');
  saved.push({...window.currentAddress,time:new Date().toISOString()});
  localStorage.setItem('saved_addresses',JSON.stringify(saved));
  renderSavedAddresses();
  showToast('已保存到本地！');
}

function deleteSavedAddress(index){
  const saved=JSON.parse(localStorage.getItem('saved_addresses')||'[]');
  saved.splice(index,1);
  localStorage.setItem('saved_addresses',JSON.stringify(saved));
  renderSavedAddresses();
}

function clearSavedAddresses(){
  if(!confirm('确定要清空所有已保存的地址吗？')) return;
  localStorage.removeItem('saved_addresses');
  renderSavedAddresses();
}

function copySavedCard(btn,index){
  const saved=JSON.parse(localStorage.getItem('saved_addresses')||'[]');
  const a=saved[index];if(!a) return;
  const text=a.firstName+' '+a.lastName+'\n'+a.phone+'\n'+a.email+'\n'+a.street+'\n'+a.city+', '+a.state+' '+a.zip+'\n'+a.country;
  copyText(text);
  btn.innerHTML=CHECK_SVG;btn.classList.add('copied');
  setTimeout(()=>{btn.textContent='复制全部';btn.classList.remove('copied')},1500);
  showToast('已复制！');
}

function exportSavedCSV(){
  const saved=JSON.parse(localStorage.getItem('saved_addresses')||'[]');
  if(!saved.length){showToast('请先生成地址');return}
  const BOM='\uFEFF';
  const headers=['firstName','lastName','gender','phone','email','street','city','state','zip','fullAddr','time'];
  const rows=saved.map(a=>headers.map(h=>'"'+(a[h]||'').replace(/"/g,'""')+'"').join(','));
  const csv=BOM+headers.join(',')+'\n'+rows.join('\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download='saved_addresses.csv';a.click();
  URL.revokeObjectURL(url);
}

const CHECK_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 5 13"/></svg>';

function renderSavedAddresses(){
  const container=document.getElementById('savedAddressesBody');
  if(!container) return;
  const saved=JSON.parse(localStorage.getItem('saved_addresses')||'[]');
  const countEl=document.getElementById('savedCount');
  const emptyEl=document.getElementById('savedEmpty');
  const cardsEl=document.getElementById('savedCards');
  if(countEl) countEl.textContent='已保存 '+saved.length+' 条地址';
  if(!saved.length){
    if(emptyEl) emptyEl.style.display='block';
    if(cardsEl) cardsEl.style.display='none';
    return;
  }
  if(emptyEl) emptyEl.style.display='none';
  if(cardsEl) cardsEl.style.display='grid';
  cardsEl.innerHTML=saved.map((a,i)=>`
    <div class="saved-card">
      <div class="saved-card-header">
        <span class="saved-name">${escapeHtml(a.firstName)} ${escapeHtml(a.lastName)}</span>
        <span class="saved-gender">${escapeHtml(a.gender)}</span>
      </div>
      <div class="saved-card-body">
        <div class="saved-line"><span class="saved-label">电话</span><span class="saved-val">${escapeHtml(a.phone)}</span></div>
        <div class="saved-line"><span class="saved-label">邮箱</span><span class="saved-val">${escapeHtml(a.email)}</span></div>
        <div class="saved-line"><span class="saved-label">街道</span><span class="saved-val">${escapeHtml(a.street)}</span></div>
        <div class="saved-line"><span class="saved-label">城市</span><span class="saved-val">${escapeHtml(a.city)}, ${escapeHtml(a.state)} ${escapeHtml(a.zip)}</span></div>
        <div class="saved-line"><span class="saved-label">国家</span><span class="saved-val">${escapeHtml(a.country)}</span></div>
      </div>
      <div class="saved-card-footer">
        <span class="saved-time">${new Date(a.time).toLocaleString()}</span>
        <div class="saved-card-actions">
          <button class="saved-copy-btn" onclick="copySavedCard(this,${i})">复制全部</button>
          <button class="saved-del-btn" onclick="deleteSavedAddress(${i})">删除</button>
        </div>
      </div>
    </div>
  `).join('');
}

// 页面加载时渲染已保存地址
document.addEventListener('DOMContentLoaded',()=>{
  renderSavedAddresses();
});

async function copyText(text){
  try{await navigator.clipboard.writeText(text);return true}
  catch{
    const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.left='-999px';
    document.body.appendChild(ta);ta.select();document.execCommand('copy');document.body.removeChild(ta);return true;
  }
}

function escapeHtml(str){const d=document.createElement('div');d.textContent=str;return d.innerHTML}

function showToast(msg){
  const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'),2000);
}

// Init
renderCountrySelect();