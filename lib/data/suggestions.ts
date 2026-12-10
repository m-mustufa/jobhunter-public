// Suggestion lists for the Settings dropdowns. They are only suggestions: users can also type
// anything, because matching is on the text of a job's location/title.

const list = (s: string) => s.split("|").map((x) => x.trim()).filter(Boolean);

export const COUNTRIES = list(
  "Afghanistan|Albania|Algeria|Argentina|Armenia|Australia|Austria|Azerbaijan|Bahrain|Bangladesh|Belarus|Belgium|Bolivia|Bosnia and Herzegovina|Brazil|Bulgaria|Cambodia|Cameroon|Canada|Chile|China|Colombia|Costa Rica|Croatia|Cyprus|Czech Republic|Denmark|Dominican Republic|Ecuador|Egypt|Estonia|Ethiopia|Finland|France|Georgia|Germany|Ghana|Greece|Guatemala|Hong Kong|Hungary|Iceland|India|Indonesia|Iraq|Ireland|Israel|Italy|Japan|Jordan|Kazakhstan|Kenya|Kuwait|Latvia|Lebanon|Lithuania|Luxembourg|Malaysia|Malta|Mexico|Morocco|Nepal|Netherlands|New Zealand|Nigeria|Norway|Oman|Pakistan|Panama|Peru|Philippines|Poland|Portugal|Qatar|Romania|Russia|Saudi Arabia|Serbia|Singapore|Slovakia|Slovenia|South Africa|South Korea|Spain|Sri Lanka|Sweden|Switzerland|Taiwan|Tanzania|Thailand|Tunisia|Turkey|Uganda|Ukraine|United Arab Emirates|UAE|United Kingdom|UK|United States|USA|Uruguay|Uzbekistan|Venezuela|Vietnam|Zambia|Zimbabwe",
);

export const CITIES = list(
  "Abu Dhabi|Dubai|Sharjah|Ajman|Ras Al Khaimah|Al Ain|Doha|Riyadh|Jeddah|Dammam|NEOM|Kuwait City|Manama|Muscat|Amman|Beirut|Cairo|Alexandria|Casablanca|Tunis|Nairobi|Lagos|Accra|Johannesburg|Cape Town|Addis Ababa|Karachi|Lahore|Islamabad|Rawalpindi|Faisalabad|Peshawar|Delhi|Mumbai|Bangalore|Hyderabad|Chennai|Pune|Kolkata|Gurgaon|Noida|Dhaka|Colombo|Kathmandu|Singapore|Kuala Lumpur|Jakarta|Bangkok|Manila|Ho Chi Minh City|Hanoi|Hong Kong|Shanghai|Beijing|Shenzhen|Tokyo|Seoul|Taipei|Sydney|Melbourne|Brisbane|Perth|Auckland|London|Manchester|Birmingham|Edinburgh|Glasgow|Bristol|Leeds|Dublin|Paris|Lyon|Berlin|Munich|Frankfurt|Hamburg|Amsterdam|Rotterdam|Brussels|Luxembourg|Zurich|Geneva|Vienna|Madrid|Barcelona|Lisbon|Milan|Rome|Athens|Istanbul|Ankara|Stockholm|Copenhagen|Oslo|Helsinki|Warsaw|Prague|Budapest|Bucharest|Sofia|Kyiv|Tbilisi|Almaty|New York|San Francisco|Los Angeles|Seattle|Austin|Boston|Chicago|Washington DC|Atlanta|Dallas|Houston|Denver|Miami|San Diego|Toronto|Vancouver|Montreal|Calgary|Ottawa|Mexico City|Sao Paulo|Buenos Aires|Bogota|Santiago|Lima",
);

/** Locations dropdown: countries and major cities, plus "Remote" is a separate checkbox. */
export const PLACES = [...CITIES, ...COUNTRIES];

export const TITLE_SUGGESTIONS = list(
  "Manager|Senior Manager|Associate Director|Director|Senior Director|Head of|Vice President|VP|SVP|Chief|Team Lead|Lead|Principal|Software Engineer|Frontend Developer|Backend Developer|Full Stack Developer|Mobile Developer|DevOps Engineer|Data Engineer|Machine Learning Engineer|QA Engineer|UI/UX Designer|Data Scientist|Analyst|Consultant|Architect|Product Manager|Project Manager|Designer|Accountant|Auditor|Counsel|Specialist|Executive|Officer|Coordinator|Controller|Partner",
);

export const EXCLUDE_SUGGESTIONS = list(
  "Intern|Internship|Trainee|Graduate|Junior|Assistant|Apprentice|Temporary|Part-time|Contract|Volunteer|Secretary|Receptionist",
);

export const FIELD_SUGGESTIONS = list(
  "Banking|Finance|Insurance|Energy|Oil & Gas|Renewables|Healthcare|Pharma|Technology|Software|AI|Telecom|Aviation|Logistics|Real Estate|Construction|Engineering|Government|Education|Consulting|Legal|Retail|Hospitality|Manufacturing|Defence|Media|Sustainability",
);
