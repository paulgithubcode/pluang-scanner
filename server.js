const BOT_TOKEN = process.env.BOT_TOKEN;
const CHAT_ID = process.env.CHAT_ID;

let sentCoins = {};


// =============================
// UTIL
// =============================

function sleep(ms){
  return new Promise(r => setTimeout(r, ms));
}


// =============================
// AMBIL PAIRS DARI GITHUB JSON
// =============================

async function getPluangPairs(){

  try{

    const res = await fetch(
      "https://raw.githubusercontent.com/paulgithubcode/sind/main/pairs.json"
    );

    const data = await res.json();

    // support:
    // ["BTC","ETH"]
    // atau
    // { data:["BTC","ETH"] }

    if(Array.isArray(data)){
      return data;
    }

    if(data.data){
      return data.data;
    }

    return [];

  }catch(e){

    console.log("gagal load pairs json");

    return [];

  }

}


// =============================
// CONVERT → BINANCE SYMBOL
// =============================

function toBinance(symbol){

  return symbol.toUpperCase() + "USDT";

}


// =============================
// BINANCE KLINES
// =============================

async function getKlines(symbol){

  try{

    const url =
      `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=15m&limit=60`;

    const res = await fetch(url);

    if(!res.ok) return null;

    const data = await res.json();

    if(data.code) return null;

    return data;

  }catch(e){

    return null;

  }

}


// =============================
// USDT → IDR
// =============================

async function getUSDTIDR(){

  try{

    const res = await fetch(
      "https://api.binance.com/api/v3/ticker/price?symbol=USDTIDR"
    );

    const data = await res.json();

    return parseFloat(data.price);

  }catch(e){

    return 16000;

  }

}


// =============================
// EMA
// =============================

function calculateEMA(data, period){

  let k = 2 / (period + 1);

  let ema = data[0];

  for(let i = 1; i < data.length; i++){

    ema = data[i] * k + ema * (1 - k);

  }

  return ema;

}


// =============================
// SIGNAL
// =============================

function getSignal(dev, rvol, ema20, ema50, price){

  if(
    price > ema20 &&
    ema20 > ema50 &&
    dev > 7 &&
    rvol > 2
  ){

    return "🚀 STRONG PUMP";

  }

  if(
    price > ema20 &&
    ema20 > ema50
  ){

    return "🟢 UPTREND";

  }

  return "SKIP";

}


// =============================
// TELEGRAM SEND
// =============================

async function sendTelegram(msg){

  try{

    await fetch(
      `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          chat_id: CHAT_ID,
          text: msg
        })
      }
    );

  }catch(e){

    console.log("telegram error");

  }

}


// =============================
// SCAN COIN
// =============================

async function scan(pair){

  try{

    const symbol = toBinance(pair);

    const klines = await getKlines(symbol);

    if(!klines) return;

    // =========================
    // DATA
    // =========================

    const closes =
      klines.map(k => parseFloat(k[4]));

    const volumes =
      klines.map(k => parseFloat(k[5]));

    // =========================
    // PRICE
    // =========================

    const priceUSDT =
      closes[closes.length - 1];

    const usdtIDR =
      await getUSDTIDR();

    const priceIDR =
      priceUSDT * usdtIDR;

    // =========================
    // EMA
    // =========================

    const ema20USDT =
      calculateEMA(closes.slice(-30), 20);

    const ema50USDT =
      calculateEMA(closes, 50);

    const ema20 =
      ema20USDT * usdtIDR;

    const ema50 =
      ema50USDT * usdtIDR;

    // =========================
    // DEV %
    // =========================

    const dev =
      ((priceUSDT - ema20USDT) / ema20USDT) * 100;

    // =========================
    // RVOL
    // =========================

    const currentVol =
      volumes[volumes.length - 1];

    const avgVol =
      volumes.slice(-20)
      .reduce((a,b)=>a+b,0) / 20;

    const rvol =
      currentVol / avgVol;

    // =========================
    // SIGNAL
    // =========================

    const signal =
      getSignal(dev, rvol, ema20, ema50, priceIDR);

    console.log(pair, signal);

    // =========================
    // TELEGRAM ALERT
    // =========================

    if(signal === "🚀 STRONG PUMP"){

      if(!sentCoins[pair]){

        let msg =
`🚀 STRONG PUMP

Coin   : ${pair}

Binance: ${symbol}

Price  : Rp ${priceIDR.toLocaleString("id-ID")}

EMA20  : ${ema20.toFixed(0)}

EMA50  : ${ema50.toFixed(0)}

RVOL   : ${rvol.toFixed(2)}

Dev %  : ${dev.toFixed(2)}

Signal : ${signal}

Time   : ${new Date().toLocaleString()}
`;

        await sendTelegram(msg);

        sentCoins[pair] = true;

      }

    }else{

      sentCoins[pair] = false;

    }

  }catch(e){

    console.log("error:", pair);

  }

}


// =============================
// MAIN LOOP
// =============================

async function start(){

  const coins = await getPluangPairs();

  console.log("TOTAL COINS:", coins.length);

	while(true){

	  const startTime = Date.now();

	  for(let i = 0; i < coins.length; i++){

		await scan(coins[i]);

		await sleep(300);

	  }

	  const duration =
		((Date.now() - startTime)/1000).toFixed(2);

	  console.log(`cycle done (${duration}s)`);

	}
}

start();