import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

// define the game and moard
const game = new Chess();
const board = Chessboard("board", {
    position: "start",
    draggable: false,
    pieceTheme: "./pieces/{piece}.png"
});
const stockfish = new Worker("stockfish/stockfish-19-lite-single.js")

const movehistory = []
let movehistoryIndex = 0;
const beforeMove = null

// movable pieces
let selectedSquare = null;
function clearHighlights() {
    document
        .querySelectorAll("#board .legal-square, #board .legal-capture")
        .forEach(square => {
            square.classList.remove("legal-square", "legal-capture");
        });
}

function showLegalMoves(square) {
    const legalMoves = game.moves({
        square,
        verbose: true
    });

    legalMoves.forEach(move => {
        const target = document.querySelector(
            `#board [data-square="${move.to}"]`
        );

        if (!target) return;

        target.classList.add(
            move.captured ? "legal-capture" : "legal-square"
        );
    });
}

function makeMove(from, to) {
    // Prevent moves while reviewing an earlier position
    if (movehistoryIndex !== movehistory.length) {
        return false;
    }

    let move

    try {
        move = game.move({
            from,
            to,
            promotion: "q"
        });
    } catch {
        return
    }

    if (!move) return false;

    logMovehistory(move);

    if (move.captured) {
        const capturedColor = move.color === "w" ? "b" : "w";

        const pieceName =
            capturedColor + move.captured.toUpperCase();

        const slot = document.querySelector(
            capturedColor === "b"
                ? "#capturedblackpieces"
                : "#capturedwhitepieces"
        );

        const image = document.createElement("img");

        image.src = `./pieces/${pieceName}.png`;
        image.alt = pieceName;
        image.className = "captured-piece";

        slot.appendChild(image);
    }

    board.position(game.fen(), false);
    evaluateFen(game.fen(), 15, movehistory.length - 1);

    rotateCheckmateKing();
    updateMoveHistory();
    updateCheckHighlight();
    const gameended = checkGameEnd();
    const gameendscreen = document.getElementById("gameendscreen")
    const gameendtitle = document.getElementById("gameendtitle")
    const gameenddescription = document.getElementById("gameenddescription")
    
    if (gameended !== false) {
        gameenddescription.textContent = gameended[1];
        gameendtitle.textContent = gameended[0];
        gameendscreen.style.display = "grid";
    }

    clearHighlights();
    selectedSquare = null;

    return true;

}

function rotateCheckmateKing() {
    // Reset all pieces first
    document.querySelectorAll("#board img").forEach(image => {
        image.style.transform = "";
    });

    if (!game.isCheckmate()) return;

    const losingColor = game.turn();

    for (const row of game.board()) {
        for (const piece of row) {
            if (!piece || piece.type !== "k" || piece.color !== losingColor) {
                continue;
            }

            const square = `${piece.square ? piece.square : ""}`;
            const kingImage = document.querySelector(
                `#board [data-square="${square}"] img`
            );

            if (kingImage) {
                kingImage.style.transform = "rotate(90deg)";
            }
        }
    }

}

function logMovehistory(move) {
    movehistory.push({
        san: move.san,
        from: move.from,
        to: move.to,
        captured: move.captured || null,
        fen: game.fen(),
        advantage: null
    });

    movehistoryIndex = movehistory.length;
}

// click and select
document.querySelector("#board").addEventListener("click", event => {
    if (movehistoryIndex !== movehistory.length) {
        return;
    }

    const squareElement = event.target.closest("[data-square]");
    if (!squareElement) return;

    const square = squareElement.dataset.square;
    const piece = game.get(square);

    clearHighlights();

    if (selectedSquare) {
        // If another own piece was clicked, reselect it
        if (piece?.color === game.turn()) {
            selectedSquare = square;

            showLegalMoves(square);

            return;
        }

        // Otherwise, attempt a move
        if (makeMove(selectedSquare, square)) return;
        selectedSquare = null;
    }

    // Select a piece when no piece is selected
    if (piece?.color === game.turn()) {
        selectedSquare = square;

        showLegalMoves(square);
    }
});

document.querySelector("#undobutton").addEventListener("click", () => {
    if (movehistory.length === 0) return;

    movehistory.pop();
    movehistoryIndex = movehistory.length;
    showPosition();
    
    
    const lastMove = movehistory[movehistory.length - 1];
    printAdvantage(lastMove?.advantage ?? null);

    updateMoveHistory();
});

document.querySelector("#backbutton").addEventListener("click", () => {
    if (movehistoryIndex === 0) return;

    movehistoryIndex--;
    showPosition();
    const historyIndex = movehistoryIndex - 1;
    const currentMove =
        historyIndex >= 0
            ? movehistory[historyIndex]
            : null;

    printAdvantage(currentMove?.advantage ?? null);
});

document.querySelector("#nextbutton").addEventListener("click", () => {
    if (movehistoryIndex >= movehistory.length) return;

    movehistoryIndex++;
    showPosition();
    const historyIndex = movehistoryIndex - 1;
    const currentMove =
        historyIndex >= 0
            ? movehistory[historyIndex]
            : null;

    printAdvantage(currentMove?.advantage ?? null);
});

document.querySelector("#exitendscreen").addEventListener("click", () => {
    const gameendscreen = document.getElementById("gameendscreen");
    gameendscreen.style.display = "none";
})

document.querySelector("#endscreennewgamebutton").addEventListener("click", () => {
    game.reset();
    movehistory.length = 0;
    movehistoryIndex = 0;

    board.position("start", false);
    renderCapturedPieces();
    updateMoveHistory();
    rotateCheckmateKing();
    updateCheckHighlight();

    document.getElementById("gameendscreen").style.display = "none";

    // Show a neutral bar while Stockfish evaluates the starting position
    printAdvantage(null);
    evaluateFen(game.fen());
});

document.querySelector("#newgamebutton").addEventListener("click", () => {
    game.reset();
    movehistory.length = 0;
    movehistoryIndex = 0;

    board.position("start", false);
    renderCapturedPieces();
    updateMoveHistory();
    rotateCheckmateKing();
    updateCheckHighlight();

    // Show a neutral bar while Stockfish evaluates the starting position
    printAdvantage(null);
    evaluateFen(game.fen());
})

// Restore the board and synchronize chess.js
function showPosition() {
    clearHighlights();
    selectedSquare = null;

    if (movehistoryIndex === 0) {
        game.reset();
        board.position("start", false);
    } else {
        const fen = movehistory[movehistoryIndex - 1].fen;
        game.load(fen);
        board.position(fen, false);
    }

    rotateCheckmateKing();
    renderCapturedPieces();
    updateCheckHighlight();

    const historyIndex = movehistoryIndex - 1;
    const savedAdvantage =
        historyIndex >= 0 ? movehistory[historyIndex].advantage : null;

    printAdvantage(savedAdvantage);
}

function renderCapturedPieces() {
    document.querySelector("#capturedblackpieces").replaceChildren();
    document.querySelector("#capturedwhitepieces").replaceChildren();

    for (let index = 0; index < movehistoryIndex; index++) {
        const entry = movehistory[index];
        if (!entry.captured) continue;

        const moveColor = index % 2 === 0 ? "w" : "b";
        const capturedColor = moveColor === "w" ? "b" : "w";
        const pieceName =
            capturedColor + entry.captured.toUpperCase();

        const slot = document.querySelector(
            capturedColor === "b"
                ? "#capturedblackpieces"
                : "#capturedwhitepieces"
        );

        const image = document.createElement("img");
        image.src = `./pieces/${pieceName}.png`;
        image.alt = pieceName;
        image.className = "captured-piece";
        slot.appendChild(image);
    }
}

let engineReady = false;
let searching = false;
let stopRequested = false;
let pendingSearch = null;
let activeTurn = "w";
let latestEval = null;
let activeSearch = null;

function startPendingSearch() {
    if (!engineReady || searching || !pendingSearch) return;

    const request = pendingSearch;
    activeSearch = request
    pendingSearch = null;

    activeTurn = request.fen.split(" ")[1];
    latestEval = null;
    searching = true;
    stopRequested = false;

    stockfish.postMessage(`position fen ${request.fen}`);
    stockfish.postMessage(`go depth ${request.depth}`);
}

function evaluateFen(fen, depth = 15, historyIndex = null) {
    // Keep only the latest requested position
    pendingSearch = { fen, depth, historyIndex };

    if (searching) {
        if (!stopRequested) {
            stopRequested = true;
            stockfish.postMessage("stop");
        }
        return;
    }

    startPendingSearch();
}

function printAdvantage(evalObj) {
    let advantageValue = 0;

    if (!evalObj) {
        advantageValue = 0;
    } else if (evalObj.type === "mate") {
        advantageValue = evalObj.value > 0 ? 100 : -100;
    } else {
        advantageValue = parseFloat(evalObj.value);
    }

    const clampedValue =
        Math.max(-10, Math.min(10, advantageValue));

    // Gradual bar movement
    const barPosition =
        50 - (clampedValue / 10) * 50;

    // Text stays at one of the two ends
    const textPosition =
        advantageValue > 0 ? 96 :
        advantageValue < 0 ? 0 :
        50;

    const advantageBar =
        document.getElementById("advantagebar");

    const advantageNumber =
        document.getElementById("advantagenumber");

    if (advantageBar) {
        advantageBar.style.setProperty(
            "--advantage-position",
            `${barPosition}%`
        );
    }

    if (advantageNumber) {
        advantageNumber.style.top = `${textPosition}%`;
        advantageNumber.style.color =
            advantageValue > 0 ? "black" : "white";

        advantageNumber.textContent =
            evalObj?.type === "mate"
                ? evalObj.value > 0
                    ? `M${evalObj.value}`
                    : `-M${Math.abs(evalObj.value)}`
                : evalObj?.value ?? "";
    }
}

function updateMoveHistory() {
    const whiteElement = document.getElementById("whitemovehistory");
    const blackElement = document.getElementById("blackmovehistory");
    const numberElement = document.getElementById("movehistorynumber");

    if (!whiteElement || !blackElement || !numberElement) return;

    const rows = [];
    const whiteMoves = [];
    const blackMoves = [];
    const numbers = [];

    for (let i = 0; i < movehistory.length; i += 2) {
        const moveNumber = i / 2 + 1;

        numbers.push(`${moveNumber}.`);
        whiteMoves.push(movehistory[i].san);
        blackMoves.push(movehistory[i + 1]?.san ?? "");
    }

    numberElement.textContent = numbers.join("\n");
    whiteElement.textContent = whiteMoves.join("\n");
    blackElement.textContent = blackMoves.join("\n");
}

function updateCheckHighlight() {
    document.querySelectorAll("#board .king-in-check")
        .forEach(square => square.classList.remove("king-in-check"));

    if (!game.isCheck()) return;

    const files = "abcdefgh";
    const rows = game.board();
    const checkedColor = game.turn();

    for (let row = 0; row < 8; row++) {
        for (let file = 0; file < 8; file++) {
            const piece = rows[row][file];

            if (piece?.type === "k" && piece.color === checkedColor) {
                const squareName = `${files[file]}${8 - row}`;
                document.querySelector(
                    `#board [data-square="${squareName}"]`
                )?.classList.add("king-in-check");
                return;
            }
        }
    }
}

function checkGameEnd() {
    if (!game.isGameOver()) return false;

    if (game.isCheckmate()) {
        const winner = game.turn() === "w" ? "Black" : "White";
        return [`${winner} wins`, `${winner} wins by checkmate.`];
    }

    if (game.isStalemate()) {
        return ["Draw", "Draw by stalemate."];
    }

    if (game.isThreefoldRepetition()) {
        return ["Draw", "Draw by threefold repetition."];
    }

    if (game.isInsufficientMaterial()) {
        return ["Draw", "Draw by insufficient material."];
    }

    const halfmoveClock = Number(game.fen().split(" ")[4]);
    if (halfmoveClock >= 100) {
        return ["Draw", "Draw by the fifty-move rule."];
    }

    return ["Draw", "The game ended in a draw."];
}

stockfish.onmessage = event => {
    const line = event.data;

    if (line === "uciok") {
        stockfish.postMessage("isready");
        return;
    }

    if (line === "readyok") {
        engineReady = true;
        startPendingSearch();
        return;
    }

    if (line.startsWith("info") && line.includes(" score ")) {
        const tokens = line.split(/\s+/);
        const scoreIndex = tokens.indexOf("score");
        const scoreType = tokens[scoreIndex + 1];
        const scoreValue = Number(tokens[scoreIndex + 2]);

        if (!Number.isFinite(scoreValue)) return;

        // Convert the score to White's perspective
        const whiteScore = activeTurn === "b" ? -scoreValue : scoreValue;

        latestEval = scoreType === "cp"
            ? { type: "cp", value: (whiteScore / 100).toFixed(2) }
            : { type: "mate", value: whiteScore };
    }

    if (line.startsWith("bestmove")) {
        const completedSearch = activeSearch;
        const wasStopped = stopRequested;

        searching = false;
        stopRequested = false;
        activeSearch = null;

        if (pendingSearch) {
            startPendingSearch();
        } else if (!wasStopped && completedSearch && latestEval) {
            const entry = movehistory[completedSearch.historyIndex];

            // Ensure this history entry still represents the searched position
            if (entry?.fen === completedSearch.fen) {
                entry.advantage = { ...latestEval };
            }

            printAdvantage(latestEval);
        }
    }
};

stockfish.postMessage("uci");
evaluateFen(game.fen());