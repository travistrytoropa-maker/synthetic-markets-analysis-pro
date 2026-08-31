/*
===========================================================
SYNTHETIC MARKETS ANALYSIS PRO
PHASE 1 - DERIV LIVE MARKET CONNECTION
===========================================================

Responsibilities:

1. Connect to Deriv public WebSocket
2. Retrieve active symbols
3. Identify our 10 synthetic markets
4. Subscribe to live ticks
5. Display live prices
6. Handle connection errors
7. Automatically reconnect

NO AUTHENTICATION REQUIRED
===========================================================
*/


"use strict";


// ========================================================
// CONFIGURATION
// ========================================================

const DERIV_WS_URL =
    "wss://api.derivws.com/trading/v1/options/ws/public";


const TARGET_MARKETS = [

    {
        key: "V10",
        name: "Volatility 10 Index",
        aliases: [
            "Volatility 10 Index",
            "Volatility 10"
        ]
    },

    {
        key: "V25",
        name: "Volatility 25 Index",
        aliases: [
            "Volatility 25 Index",
            "Volatility 25"
        ]
    },

    {
        key: "V50",
        name: "Volatility 50 Index",
        aliases: [
            "Volatility 50 Index",
            "Volatility 50"
        ]
    },

    {
        key: "V75",
        name: "Volatility 75 Index",
        aliases: [
            "Volatility 75 Index",
            "Volatility 75"
        ]
    },

    {
        key: "V100",
        name: "Volatility 100 Index",
        aliases: [
            "Volatility 100 Index",
            "Volatility 100"
        ]
    },

    {
        key: "STEP",
        name: "Step Index",
        aliases: [
            "Step Index"
        ]
    },

    {
        key: "JUMP10",
        name: "Jump 10 Index",
        aliases: [
            "Jump 10 Index",
            "Jump 10"
        ]
    },

    {
        key: "JUMP25",
        name: "Jump 25 Index",
        aliases: [
            "Jump 25 Index",
            "Jump 25"
        ]
    },

    {
        key: "JUMP50",
        name: "Jump 50 Index",
        aliases: [
            "Jump 50 Index",
            "Jump 50"
        ]
    },

    {
        key: "JUMP75",
        name: "Jump 75 Index",
        aliases: [
            "Jump 75 Index",
            "Jump 75"
        ]
    }

];


// ========================================================
// APPLICATION STATE
// ========================================================

const state = {

    websocket: null,

    connected: false,

    reconnectTimer: null,

    reconnectAttempts: 0,

    activeSymbols: [],

    matchedMarkets: {},

    subscriptions: {},

    prices: {},

    previousPrices: {},

    lastTickTimes: {},

    requestId: 0

};


// ========================================================
// DOM ELEMENTS
// ========================================================

const elements = {

    connectionDot:
        document.getElementById("connectionDot"),

    connectionStatus:
        document.getElementById("connectionStatus"),

    connectionMessage:
        document.getElementById("connectionMessage"),

    marketsFound:
        document.getElementById("marketsFound"),

    liveStreams:
        document.getElementById("liveStreams"),

    systemStatus:
        document.getElementById("systemStatus"),

    lastUpdate:
        document.getElementById("lastUpdate"),

    marketGrid:
        document.getElementById("marketGrid"),

    systemLog:
        document.getElementById("systemLog"),

    clearLog:
        document.getElementById("clearLog")

};


// ========================================================
// INITIALIZE MARKET CARDS
// ========================================================

function initializeMarketCards() {

    elements.marketGrid.innerHTML = "";

    TARGET_MARKETS.forEach((market) => {

        const card =
            document.createElement("div");

        card.className = "market-card";

        card.id =
            `market-${market.key}`;

        card.innerHTML = `

            <div class="market-top">

                <div>

                    <div class="market-name">
                        ${market.name}
                    </div>

                    <span
                        class="market-symbol"
                        id="symbol-${market.key}"
                    >
                        Searching...
                    </span>

                </div>

                <div
                    class="market-status"
                    id="status-${market.key}"
                >
                    WAITING
                </div>

            </div>


            <div class="price-label">
                LIVE PRICE
            </div>

            <div
                class="price"
                id="price-${market.key}"
            >
                --
            </div>


            <div class="market-footer">

                <div
                    class="direction flat"
                    id="direction-${market.key}"
                >
                    WAITING
                </div>

                <div
                    class="tick-time"
                    id="time-${market.key}"
                >
                    --
                </div>

            </div>

        `;

        elements.marketGrid.appendChild(card);

    });

}


// ========================================================
// REQUEST ID
// ========================================================

function nextRequestId() {

    state.requestId += 1;

    return state.requestId;

}


// ========================================================
// LOGGING
// ========================================================

function log(message, type = "info") {

    if (!elements.systemLog) {
        return;
    }

    const now =
        new Date();

    const time =
        now.toLocaleTimeString();

    const entry =
        document.createElement("div");

    entry.className =
        "log-entry";

    entry.innerHTML = `

        <span class="log-time">
            ${time}
        </span>

        <span>
            ${escapeHtml(message)}
        </span>

    `;

    elements.systemLog.prepend(entry);

    while (
        elements.systemLog.children.length > 100
    ) {

        elements.systemLog.removeChild(
            elements.systemLog.lastChild
        );

    }

}


// ========================================================
// HTML ESCAPE
// ========================================================

function escapeHtml(value) {

    return String(value)

        .replaceAll("&", "&amp;")

        .replaceAll("<", "&lt;")

        .replaceAll(">", "&gt;")

        .replaceAll('"', "&quot;")

        .replaceAll("'", "&#039;");

}


// ========================================================
// CONNECTION UI
// ========================================================

function setConnectionUI(
    status,
    message,
    type = "connecting"
) {

    elements.connectionStatus.textContent =
        status;

    elements.connectionMessage.textContent =
        message;


    elements.connectionDot.className =
        "connection-dot";


    if (type === "connected") {

        elements.connectionDot.classList.add(
            "connected"
        );

    }


    if (type === "error") {

        elements.connectionDot.classList.add(
            "error"
        );

    }

}


// ========================================================
// CONNECT TO DERIV
// ========================================================

function connectToDeriv() {

    clearTimeout(
        state.reconnectTimer
    );


    if (
        state.websocket &&
        (
            state.websocket.readyState ===
            WebSocket.OPEN ||

            state.websocket.readyState ===
            WebSocket.CONNECTING
        )
    ) {

        return;

    }


    setConnectionUI(
        "Connecting...",
        "Opening Deriv market connection"
    );


    updateSystemStatus(
        "CONNECTING"
    );


    log(
        "Connecting to Deriv public market WebSocket..."
    );


    try {

        state.websocket =
            new WebSocket(
                DERIV_WS_URL
            );

    } catch (error) {

        handleConnectionError(
            "Unable to create WebSocket"
        );

        return;

    }


    state.websocket.onopen =
        handleOpen;


    state.websocket.onmessage =
        handleMessage;


    state.websocket.onerror =
        handleWebSocketError;


    state.websocket.onclose =
        handleClose;

}


// ========================================================
// CONNECTION OPEN
// ========================================================

function handleOpen() {

    state.connected = true;

    state.reconnectAttempts = 0;


    setConnectionUI(
        "CONNECTED",
        "Deriv public market data online",
        "connected"
    );


    updateSystemStatus(
        "ONLINE"
    );


    log(
        "Deriv WebSocket connection established."
    );


    requestActiveSymbols();

}


// ========================================================
// REQUEST ACTIVE SYMBOLS
// ========================================================

function requestActiveSymbols() {

    const request = {

        active_symbols: "brief",

        req_id: nextRequestId()

    };


    send(request);


    log(
        "Requesting active synthetic markets..."
    );

}


// ========================================================
// SEND REQUEST
// ========================================================

function send(request) {

    if (
        !state.websocket ||
        state.websocket.readyState !==
        WebSocket.OPEN
    ) {

        log(
            "Cannot send request: WebSocket is not open."
        );

        return false;

    }


    try {

        state.websocket.send(
            JSON.stringify(request)
        );

        return true;

    } catch (error) {

        log(
            `Send error: ${error.message}`
        );

        return false;

    }

}


// ========================================================
// MESSAGE HANDLER
// ========================================================

function handleMessage(event) {

    let data;


    try {

        data =
            JSON.parse(event.data);

    } catch (error) {

        log(
            "Received invalid JSON from Deriv."
        );

        return;

    }


    if (data.error) {

        handleDerivError(
            data
        );

        return;

    }


    switch (data.msg_type) {

        case "active_symbols":

            handleActiveSymbols(
                data
            );

            break;


        case "tick":

            handleTick(
                data
            );

            break;


        case "ping":

            break;


        default:

            break;

    }

}


// ========================================================
// ACTIVE SYMBOLS
// ========================================================

function handleActiveSymbols(data) {

    if (
        !Array.isArray(
            data.active_symbols
        )
    ) {

        log(
            "Deriv returned no active symbol list."
        );

        return;

    }


    state.activeSymbols =
        data.active_symbols;


    log(
        `Deriv returned ${state.activeSymbols.length} active symbols.`
    );


    findTargetMarkets();

}


// ========================================================
// FIND OUR 10 MARKETS
// ========================================================

function findTargetMarkets() {

    state.matchedMarkets = {};


    TARGET_MARKETS.forEach(
        (target) => {

            const match =
                state.activeSymbols.find(
                    (symbol) => {

                        const name =
                            String(
                                symbol.underlying_symbol_name ||
                                symbol.display_name ||
                                ""
                            ).toLowerCase();


                        const symbolCode =
                            String(
                                symbol.underlying_symbol ||
                                symbol.symbol ||
                                ""
                            ).toLowerCase();


                        return target.aliases.some(
                            (alias) => {

                                const cleanAlias =
                                    alias.toLowerCase();

                                return (
                                    name === cleanAlias ||
                                    name.includes(cleanAlias)
                                );

                            }
                        ) || symbolCode.includes(
                            target.key.toLowerCase()
                        );

                    }
                );


            if (match) {

                const symbolCode =
                    match.underlying_symbol ||
                    match.symbol;


                state.matchedMarkets[
                    target.key
                ] = {

                    ...target,

                    symbol:
                        symbolCode,

                    displayName:
                        match.underlying_symbol_name ||
                        match.display_name ||
                        target.name,

                    raw:
                        match

                };

            }

        }
    );


    const found =
        Object.keys(
            state.matchedMarkets
        ).length;


    elements.marketsFound.textContent =
        `${found} / ${TARGET_MARKETS.length}`;


    log(
        `Matched ${found} of ${TARGET_MARKETS.length} requested markets.`
    );


    updateMarketCards();


    subscribeToMatchedMarkets();

}


// ========================================================
// UPDATE MARKET CARDS AFTER DISCOVERY
// ========================================================

function updateMarketCards() {

    TARGET_MARKETS.forEach(
        (target) => {

            const market =
                state.matchedMarkets[
                    target.key
                ];


            const symbolElement =
                document.getElementById(
                    `symbol-${target.key}`
                );


            const statusElement =
                document.getElementById(
                    `status-${target.key}`
                );


            if (market) {

                symbolElement.textContent =
                    market.symbol;


                statusElement.textContent =
                    "READY";

            } else {

                symbolElement.textContent =
                    "Not found";


                statusElement.textContent =
                    "NOT FOUND";

            }

        }
    );

}


// ========================================================
// SUBSCRIBE TO LIVE TICKS
// ========================================================

function subscribeToMatchedMarkets() {

    Object.values(
        state.matchedMarkets
    ).forEach(
        (market) => {

            subscribeToTicks(
                market.symbol,
                market.key
            );

        }
    );

}


// ========================================================
// TICK SUBSCRIPTION
// ========================================================

function subscribeToTicks(
    symbol,
    marketKey
) {

    if (
        state.subscriptions[
            marketKey
        ]
    ) {

        return;

    }


    const request = {

        ticks: symbol,

        subscribe: 1,

        req_id: nextRequestId()

    };


    if (
        send(request)
    ) {

        state.subscriptions[
            marketKey
        ] = true;


        log(
            `Live tick stream started: ${marketKey} (${symbol})`
        );

    }

}


// ========================================================
// HANDLE TICK
// ========================================================

function handleTick(data) {

    if (
        !data.tick
    ) {

        return;

    }


    const symbol =
        data.tick.symbol ||
        data.tick.underlying_symbol;


    const quote =
        Number(
            data.tick.quote
        );


    const epoch =
        Number(
            data.tick.epoch
        );


    if (
        !symbol ||
        !Number.isFinite(quote)
    ) {

        return;

    }


    const market =
        Object.values(
            state.matchedMarkets
        ).find(
            (item) =>
                item.symbol === symbol
        );


    if (!market) {

        return;

    }


    const key =
        market.key;


    const previous =
        state.prices[key];


    state.previousPrices[key] =
        previous;


    state.prices[key] =
        quote;


    state.lastTickTimes[key] =
        epoch;


    updateMarketPrice(
        key,
        quote,
        previous,
        epoch
    );


    updateGlobalTickStats();

}


// ========================================================
// UPDATE MARKET PRICE
// ========================================================

function updateMarketPrice(
    key,
    price,
    previous,
    epoch
) {

    const priceElement =
        document.getElementById(
            `price-${key}`
        );


    const directionElement =
        document.getElementById(
            `direction-${key}`
        );


    const timeElement =
        document.getElementById(
            `time-${key}`
        );


    const statusElement =
        document.getElementById(
            `status-${key}`
        );


    if (!priceElement) {

        return;

    }


    priceElement.textContent =
        formatPrice(price);


    statusElement.textContent =
        "LIVE";


    statusElement.classList.add(
        "live"
    );


    if (
        previous !== undefined
    ) {

        if (price > previous) {

            directionElement.textContent =
                "▲ UP";

            directionElement.className =
                "direction up";

        }

        else if (price < previous) {

            directionElement.textContent =
                "▼ DOWN";

            directionElement.className =
                "direction down";

        }

        else {

            directionElement.textContent =
                "— FLAT";

            directionElement.className =
                "direction flat";

        }

    }


    if (
        Number.isFinite(epoch)
    ) {

        timeElement.textContent =
            new Date(
                epoch * 1000
            ).toLocaleTimeString();

    }


    elements.lastUpdate.textContent =
        new Date().toLocaleTimeString();

}


// ========================================================
// FORMAT PRICE
// ========================================================

function formatPrice(price) {

    if (!Number.isFinite(price)) {

        return "--";

    }


    return price.toLocaleString(
        undefined,
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 8
        }
    );

}


// ========================================================
// GLOBAL STREAM COUNT
// ========================================================

function updateGlobalTickStats() {

    const count =
        Object.keys(
            state.prices
        ).length;


    elements.liveStreams.textContent =
        count;

}


// ========================================================
// DERIV ERROR
// ========================================================

function handleDerivError(data) {

    const errorMessage =
        data.error?.message ||
        data.error?.code ||
        "Unknown Deriv error";


    log(
        `Deriv API error: ${errorMessage}`
    );


    updateSystemStatus(
        "API ERROR"
    );

}


// ========================================================
// WEBSOCKET ERROR
// ========================================================

function handleWebSocketError() {

    setConnectionUI(
        "ERROR",
        "WebSocket connection error",
        "error"
    );


    updateSystemStatus(
        "ERROR"
    );


    log(
        "Deriv WebSocket reported a connection error."
    );

}


// ========================================================
// CONNECTION CLOSED
// ========================================================

function handleClose() {

    state.connected = false;


    setConnectionUI(
        "DISCONNECTED",
        "Attempting automatic reconnection",
        "error"
    );


    updateSystemStatus(
        "RECONNECTING"
    );


    log(
        "Deriv connection closed."
    );


    scheduleReconnect();

}


// ========================================================
// GENERIC CONNECTION ERROR
// ========================================================

function handleConnectionError(
    message
) {

    state.connected = false;


    setConnectionUI(
        "ERROR",
        message,
        "error"
    );


    updateSystemStatus(
        "ERROR"
    );


    log(
        message
    );


    scheduleReconnect();

}


// ========================================================
// AUTOMATIC RECONNECT
// ========================================================

function scheduleReconnect() {

    if (
        state.reconnectTimer
    ) {

        return;

    }


    state.reconnectAttempts += 1;


    const delay =
        Math.min(
            30000,
            2000 *
            Math.pow(
                1.5,
                Math.min(
                    state.reconnectAttempts,
                    6
                )
            )
        );


    log(
        `Reconnecting in ${Math.round(delay / 1000)} seconds...`
    );


    state.reconnectTimer =
        setTimeout(
            () => {

                state.reconnectTimer =
                    null;


                resetConnectionState();

                connectToDeriv();

            },
            delay
        );

}


// ========================================================
// RESET CONNECTION STATE
// ========================================================

function resetConnectionState() {

    state.subscriptions = {};

    state.prices = {};

    state.previousPrices = {};

    state.lastTickTimes = {};

    state.matchedMarkets = {};


    TARGET_MARKETS.forEach(
        (market) => {

            const price =
                document.getElementById(
                    `price-${market.key}`
                );

            const status =
                document.getElementById(
                    `status-${market.key}`
                );

            const direction =
                document.getElementById(
                    `direction-${market.key}`
                );


            if (price) {
                price.textContent = "--";
            }


            if (status) {

                status.textContent =
                    "WAITING";

                status.classList.remove(
                    "live"
                );

            }


            if (direction) {

                direction.textContent =
                    "WAITING";

                direction.className =
                    "direction flat";

            }

        }
    );


    elements.liveStreams.textContent =
        "0";


    elements.marketsFound.textContent =
        `0 / ${TARGET_MARKETS.length}`;

}


// ========================================================
// SYSTEM STATUS
// ========================================================

function updateSystemStatus(
    status
) {

    elements.systemStatus.textContent =
        status;

}


// ========================================================
// CLEAR LOG
// ========================================================

elements.clearLog.addEventListener(
    "click",
    () => {

        elements.systemLog.innerHTML = "";

    }
);


// ========================================================
// START APPLICATION
// ========================================================

initializeMarketCards();

connectToDeriv();


// ========================================================
// DEBUG ACCESS
// ========================================================

window.SyntheticAnalysis = {

    state,

    connect:
        connectToDeriv,

    reconnect:
        () => {

            resetConnectionState();

            connectToDeriv();

        }

};