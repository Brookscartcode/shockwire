import type { AssetKind, Ticker } from "@/lib/types";
import { hashString, mulberry32 } from "@/lib/utils/random";

/**
 * Seed universe: real US-listed symbols and names (public facts), sectors and approximate sizes.
 * Prices in the mock are synthetic. Format: SYMBOL|Name|Exchange|Sector|Industry|Market cap ($B)|Base price
 */
const RAW = `
SPY|SPDR S&P 500 ETF|NYSE|Index|Broad market|560|590
QQQ|Invesco QQQ Trust|NASDAQ|Index|Large-cap growth|330|510
DIA|SPDR Dow Jones ETF|NYSE|Index|Blue chips|35|430
IWM|iShares Russell 2000 ETF|NYSE|Index|Small caps|65|225
VIXY|ProShares VIX Short-Term Futures ETF|CBOE|Volatility|Volatility|0.6|14
XLE|Energy Select Sector SPDR|NYSE|Energy|Sector ETF|36|90
XLK|Technology Select Sector SPDR|NYSE|Technology|Sector ETF|70|230
XLF|Financial Select Sector SPDR|NYSE|Financials|Sector ETF|45|48
XLV|Health Care Select Sector SPDR|NYSE|Healthcare|Sector ETF|38|145
XLY|Consumer Discretionary SPDR|NYSE|Consumer Discretionary|Sector ETF|21|210
XLP|Consumer Staples SPDR|NYSE|Consumer Staples|Sector ETF|17|80
XLI|Industrial Select Sector SPDR|NYSE|Industrials|Sector ETF|20|135
XLB|Materials Select Sector SPDR|NYSE|Materials|Sector ETF|5|90
XLU|Utilities Select Sector SPDR|NYSE|Utilities|Sector ETF|17|78
XLRE|Real Estate Select Sector SPDR|NYSE|Real Estate|Sector ETF|7|42
XLC|Communication Services SPDR|NYSE|Communication|Sector ETF|20|98
ITA|iShares US Aerospace & Defense ETF|CBOE|Defense|Sector ETF|8|160
SMH|VanEck Semiconductor ETF|NASDAQ|Semiconductors|Sector ETF|24|250
JETS|US Global Jets ETF|NYSE|Airlines|Sector ETF|1|22
BDRY|Breakwave Dry Bulk Shipping ETF|NYSE|Shipping|Freight futures|0.05|9
GLD|SPDR Gold Shares|NYSE|Gold|Commodity trust|80|245
SLV|iShares Silver Trust|NYSE|Commodities|Commodity trust|15|29
USO|United States Oil Fund|NYSE|Oil|Commodity fund|1.2|78
UNG|United States Natural Gas Fund|NYSE|Energy|Commodity fund|0.9|15
DBA|Invesco DB Agriculture Fund|NYSE|Agriculture|Commodity fund|0.8|26
TLT|iShares 20+ Year Treasury Bond ETF|NASDAQ|Rates|Treasury bonds|55|92
UUP|Invesco DB US Dollar Index Bullish|NYSE|Currencies|Dollar|0.4|28
FXI|iShares China Large-Cap ETF|NYSE|International|China|7|32
EWT|iShares MSCI Taiwan ETF|NYSE|International|Taiwan|5|52
EWJ|iShares MSCI Japan ETF|NYSE|International|Japan|14|70
EWG|iShares MSCI Germany ETF|NYSE|International|Germany|2|36
EWZ|iShares MSCI Brazil ETF|NYSE|International|Brazil|4|27
AAPL|Apple|NASDAQ|Technology|Consumer electronics|3400|228
MSFT|Microsoft|NASDAQ|Technology|Software|3200|430
NVDA|Nvidia|NASDAQ|Semiconductors|Semiconductors|3300|135
GOOGL|Alphabet|NASDAQ|Communication|Internet services|2100|172
AMZN|Amazon|NASDAQ|Consumer Discretionary|E-commerce|2000|190
META|Meta Platforms|NASDAQ|Communication|Social media|1400|560
TSLA|Tesla|NASDAQ|Consumer Discretionary|Electric vehicles|800|250
AVGO|Broadcom|NASDAQ|Semiconductors|Semiconductors|780|168
TSM|Taiwan Semiconductor|NYSE|Semiconductors|Foundry|900|175
AMD|Advanced Micro Devices|NASDAQ|Semiconductors|Semiconductors|250|155
INTC|Intel|NASDAQ|Semiconductors|Semiconductors|95|22
QCOM|Qualcomm|NASDAQ|Semiconductors|Semiconductors|185|165
MU|Micron Technology|NASDAQ|Semiconductors|Memory|110|98
ASML|ASML Holding|NASDAQ|Semiconductors|Lithography equipment|280|710
AMAT|Applied Materials|NASDAQ|Semiconductors|Chip equipment|150|180
LRCX|Lam Research|NASDAQ|Semiconductors|Chip equipment|95|74
ARM|Arm Holdings|NASDAQ|Semiconductors|Chip design|150|140
ORCL|Oracle|NYSE|Technology|Software|470|168
CRM|Salesforce|NYSE|Technology|Software|280|290
ADBE|Adobe|NASDAQ|Technology|Software|220|500
NOW|ServiceNow|NYSE|Technology|Software|190|920
PLTR|Palantir Technologies|NASDAQ|Technology|Software|160|68
CRWD|CrowdStrike|NASDAQ|Technology|Cybersecurity|85|340
PANW|Palo Alto Networks|NASDAQ|Technology|Cybersecurity|120|185
SNOW|Snowflake|NYSE|Technology|Cloud data|55|165
NET|Cloudflare|NYSE|Technology|Internet infrastructure|38|110
SHOP|Shopify|NASDAQ|Technology|E-commerce software|140|108
UBER|Uber Technologies|NYSE|Industrials|Ride-hailing|150|72
ABNB|Airbnb|NASDAQ|Consumer Discretionary|Travel|85|135
NFLX|Netflix|NASDAQ|Communication|Streaming|380|880
DIS|Walt Disney|NYSE|Communication|Entertainment|200|110
SPOT|Spotify|NYSE|Communication|Streaming|110|560
COIN|Coinbase|NASDAQ|Financials|Crypto exchange|65|260
HOOD|Robinhood Markets|NASDAQ|Financials|Brokerage|40|45
SQ|Block|NYSE|Financials|Payments|48|78
PYPL|PayPal|NASDAQ|Financials|Payments|85|82
V|Visa|NYSE|Financials|Payments|600|310
MA|Mastercard|NYSE|Financials|Payments|490|525
JPM|JPMorgan Chase|NYSE|Financials|Banks|680|240
BAC|Bank of America|NYSE|Financials|Banks|340|44
WFC|Wells Fargo|NYSE|Financials|Banks|250|75
C|Citigroup|NYSE|Financials|Banks|130|70
GS|Goldman Sachs|NYSE|Financials|Investment banking|190|590
MS|Morgan Stanley|NYSE|Financials|Investment banking|210|130
SCHW|Charles Schwab|NYSE|Financials|Brokerage|140|78
KRE|SPDR S&P Regional Banking ETF|NYSE|Financials|Regional banks|4|60
BRK.B|Berkshire Hathaway|NYSE|Financials|Conglomerate|1000|470
BLK|BlackRock|NYSE|Financials|Asset management|150|1000
XOM|Exxon Mobil|NYSE|Energy|Integrated oil|510|118
CVX|Chevron|NYSE|Energy|Integrated oil|280|155
COP|ConocoPhillips|NYSE|Energy|Exploration and production|130|108
OXY|Occidental Petroleum|NYSE|Energy|Exploration and production|48|52
SLB|Schlumberger|NYSE|Energy|Oilfield services|60|42
HAL|Halliburton|NYSE|Energy|Oilfield services|25|29
DVN|Devon Energy|NYSE|Energy|Exploration and production|23|37
EOG|EOG Resources|NYSE|Energy|Exploration and production|70|125
MPC|Marathon Petroleum|NYSE|Energy|Refining|50|160
VLO|Valero Energy|NYSE|Energy|Refining|42|135
PSX|Phillips 66|NYSE|Energy|Refining|55|130
LNG|Cheniere Energy|NYSE|Energy|Liquefied natural gas|45|200
EQT|EQT|NYSE|Energy|Natural gas|22|38
FRO|Frontline|NYSE|Shipping|Tankers|5|22
STNG|Scorpio Tankers|NYSE|Shipping|Product tankers|3|58
ZIM|ZIM Integrated Shipping|NYSE|Shipping|Container shipping|2.5|20
MATX|Matson|NYSE|Shipping|Container shipping|4.5|135
DHT|DHT Holdings|NYSE|Shipping|Tankers|1.8|11
LMT|Lockheed Martin|NYSE|Defense|Aerospace and defense|130|540
RTX|RTX|NYSE|Defense|Aerospace and defense|160|120
NOC|Northrop Grumman|NYSE|Defense|Aerospace and defense|75|500
GD|General Dynamics|NYSE|Defense|Aerospace and defense|80|290
LHX|L3Harris Technologies|NYSE|Defense|Defense electronics|45|240
HII|Huntington Ingalls|NYSE|Defense|Shipbuilding|10|250
KTOS|Kratos Defense|NASDAQ|Defense|Drones and defense|4|25
AVAV|AeroVironment|NASDAQ|Defense|Drones|5.5|195
BA|Boeing|NYSE|Industrials|Aerospace|110|175
GE|GE Aerospace|NYSE|Industrials|Jet engines|190|175
CAT|Caterpillar|NYSE|Industrials|Machinery|180|370
DE|Deere|NYSE|Industrials|Farm machinery|110|400
HON|Honeywell|NASDAQ|Industrials|Conglomerate|140|215
UPS|United Parcel Service|NYSE|Industrials|Logistics|110|130
FDX|FedEx|NYSE|Industrials|Logistics|70|285
UNP|Union Pacific|NYSE|Industrials|Railroads|145|240
DAL|Delta Air Lines|NYSE|Airlines|Airlines|38|58
UAL|United Airlines|NASDAQ|Airlines|Airlines|30|90
AAL|American Airlines|NASDAQ|Airlines|Airlines|10|15
LUV|Southwest Airlines|NYSE|Airlines|Airlines|18|30
CCL|Carnival|NYSE|Consumer Discretionary|Cruise lines|28|22
RCL|Royal Caribbean|NYSE|Consumer Discretionary|Cruise lines|60|220
MAR|Marriott International|NASDAQ|Consumer Discretionary|Hotels|75|265
F|Ford Motor|NYSE|Consumer Discretionary|Automakers|42|10.5
GM|General Motors|NYSE|Consumer Discretionary|Automakers|58|52
RIVN|Rivian Automotive|NASDAQ|Consumer Discretionary|Electric vehicles|13|13
NKE|Nike|NYSE|Consumer Discretionary|Apparel|115|76
SBUX|Starbucks|NASDAQ|Consumer Discretionary|Restaurants|110|96
MCD|McDonald's|NYSE|Consumer Discretionary|Restaurants|210|295
HD|Home Depot|NYSE|Consumer Discretionary|Home improvement|400|405
LOW|Lowe's|NYSE|Consumer Discretionary|Home improvement|150|265
TGT|Target|NYSE|Consumer Staples|Discount retail|65|140
WMT|Walmart|NYSE|Consumer Staples|Discount retail|700|87
COST|Costco|NASDAQ|Consumer Staples|Warehouse clubs|400|900
PG|Procter & Gamble|NYSE|Consumer Staples|Household products|400|170
KO|Coca-Cola|NYSE|Consumer Staples|Beverages|300|68
PEP|PepsiCo|NASDAQ|Consumer Staples|Beverages|220|160
ADM|Archer-Daniels-Midland|NYSE|Consumer Staples|Agribusiness|28|55
BG|Bunge Global|NYSE|Consumer Staples|Agribusiness|13|88
MOS|Mosaic|NYSE|Materials|Fertilizers|9|28
CF|CF Industries|NYSE|Materials|Fertilizers|15|85
NTR|Nutrien|NYSE|Materials|Fertilizers|25|50
FCX|Freeport-McMoRan|NYSE|Materials|Copper|65|45
NEM|Newmont|NYSE|Gold|Gold miners|55|48
GOLD|Barrick Gold|NYSE|Gold|Gold miners|32|18
AA|Alcoa|NYSE|Materials|Aluminum|9|38
MP|MP Materials|NYSE|Materials|Rare earths|4|24
ALB|Albemarle|NYSE|Materials|Lithium|11|95
LIN|Linde|NASDAQ|Materials|Industrial gases|220|460
NUE|Nucor|NYSE|Materials|Steel|35|150
X|United States Steel|NYSE|Materials|Steel|9|39
CLF|Cleveland-Cliffs|NYSE|Materials|Steel|6|12
UNH|UnitedHealth Group|NYSE|Healthcare|Managed care|520|560
LLY|Eli Lilly|NYSE|Healthcare|Pharmaceuticals|780|850
JNJ|Johnson & Johnson|NYSE|Healthcare|Pharmaceuticals|380|158
PFE|Pfizer|NYSE|Healthcare|Pharmaceuticals|160|28
MRNA|Moderna|NASDAQ|Healthcare|Biotech|16|42
ABBV|AbbVie|NYSE|Healthcare|Pharmaceuticals|330|185
MRK|Merck|NYSE|Healthcare|Pharmaceuticals|260|102
NVO|Novo Nordisk|NYSE|Healthcare|Pharmaceuticals|380|86
ISRG|Intuitive Surgical|NASDAQ|Healthcare|Medical devices|190|530
NEE|NextEra Energy|NYSE|Utilities|Utilities|155|76
DUK|Duke Energy|NYSE|Utilities|Utilities|88|112
CEG|Constellation Energy|NASDAQ|Utilities|Nuclear power|80|255
VST|Vistra|NYSE|Utilities|Power generation|45|135
CCJ|Cameco|NYSE|Energy|Uranium|24|55
FSLR|First Solar|NASDAQ|Energy|Solar|20|190
ENPH|Enphase Energy|NASDAQ|Energy|Solar|10|72
PLD|Prologis|NYSE|Real Estate|Industrial REIT|105|112
AMT|American Tower|NYSE|Real Estate|Tower REIT|95|205
T|AT&T|NYSE|Communication|Telecom|160|22
VZ|Verizon|NYSE|Communication|Telecom|175|41
CMCSA|Comcast|NASDAQ|Communication|Cable|150|38
BABA|Alibaba Group|NYSE|Consumer Discretionary|E-commerce|210|88
PDD|PDD Holdings|NASDAQ|Consumer Discretionary|E-commerce|150|108
NIO|NIO|NYSE|Consumer Discretionary|Electric vehicles|9|4.6
BIDU|Baidu|NASDAQ|Communication|Internet services|30|88
SONY|Sony Group|NYSE|Technology|Consumer electronics|120|20
TM|Toyota Motor|NYSE|Consumer Discretionary|Automakers|240|180
SHEL|Shell|NYSE|Energy|Integrated oil|210|66
BP|BP|NYSE|Energy|Integrated oil|85|31
SMCI|Super Micro Computer|NASDAQ|Technology|Servers|25|42
DELL|Dell Technologies|NYSE|Technology|Hardware|85|120
GME|GameStop|NYSE|Consumer Discretionary|Video game retail|10|24
AMC|AMC Entertainment|NYSE|Communication|Movie theaters|1.5|4.4
SOFI|SoFi Technologies|NASDAQ|Financials|Consumer finance|12|11
AFRM|Affirm Holdings|NASDAQ|Financials|Consumer finance|14|45
MSTR|MicroStrategy|NASDAQ|Technology|Software and bitcoin|70|340
RKLB|Rocket Lab|NASDAQ|Industrials|Space launch|11|22
LUNR|Intuitive Machines|NASDAQ|Industrials|Space|1.5|11
IONQ|IonQ|NYSE|Technology|Quantum computing|8|38
`;

const ETF_HINT = /ETF|Trust|Fund|SPDR/;
const COMMODITY_SYMBOLS = new Set(["GLD", "SLV", "USO", "UNG", "DBA", "BDRY"]);
const INDEX_SYMBOLS = new Set(["SPY", "QQQ", "DIA", "IWM", "VIXY"]);

function kindFor(symbol: string, name: string): AssetKind {
  if (INDEX_SYMBOLS.has(symbol)) return "index";
  if (COMMODITY_SYMBOLS.has(symbol)) return "commodity";
  if (ETF_HINT.test(name)) return "etf";
  return "stock";
}

export interface SeedTicker extends Ticker {
  basePrice: number;
}

export const seedTickers: SeedTicker[] = RAW.trim()
  .split("\n")
  .map((line) => {
    const [symbol, name, exchange, sector, industry, capB, price] = line.split("|");
    const kind = kindFor(symbol, name);
    const rnd = mulberry32(hashString(symbol));
    const marketCap = Number(capB) * 1e9;
    const basePrice = Number(price);
    const isStock = kind === "stock";
    const pe = isStock ? Math.round((8 + rnd() * 45) * 10) / 10 : null;
    return {
      symbol,
      name,
      exchange,
      sector,
      industry,
      kind,
      marketCap,
      basePrice,
      // Liquidity scales with size, with noise. Small names stay above or below the quality floor.
      avgVolume: Math.round(Math.max(150_000, 2_000_000 * Math.sqrt(marketCap / 1e10) * (0.4 + rnd()))),
      beta: Math.round((kind === "index" ? 1 : 0.5 + rnd() * 1.6) * 100) / 100,
      pe,
      eps: pe ? Math.round((basePrice / pe) * 100) / 100 : null,
      dividendYield: isStock && rnd() > 0.45 ? Math.round(rnd() * 400) / 100 : null,
      revenueGrowth: isStock ? Math.round((-8 + rnd() * 40) * 10) / 10 : null,
    } satisfies SeedTicker;
  });

export const tickerBySymbol = new Map(seedTickers.map((t) => [t.symbol, t]));

/** Symbols on the tape, in order. */
export const tapeSymbols = ["SPY", "QQQ", "DIA", "IWM", "USO", "GLD", "VIXY", "TLT", "UUP"];

export const tapeLabels: Record<string, string> = {
  SPY: "S&P 500",
  QQQ: "Nasdaq 100",
  DIA: "Dow",
  IWM: "Russell 2000",
  USO: "Oil",
  GLD: "Gold",
  VIXY: "Volatility",
  TLT: "Long bonds",
  UUP: "Dollar",
};
