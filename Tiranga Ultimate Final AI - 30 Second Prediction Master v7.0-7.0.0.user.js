
// ==UserScript==
// @name         Tiranga Ultimate Final AI - 30 Second Prediction Master v7.0
// @namespace    http://tampermonkey.net/
// @version      7.0.0
// @description  Ultimate AI system with 30-second prediction timing, pattern analysis, web traffic monitoring, browser database storage, and data-driven predictions
// @author       TirangaUltimateAI
// @match        https://tirangagame.top/*
// @match        https://*.tirangagame.top/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    // Ultimate Configuration
    const CONFIG = {
        PREDICTION_TRIGGER_TIME: 30, // Seconds before round ends
        AUTO_CAPTURE_ENABLED: true,
        TRAFFIC_MONITORING: true,
        PATTERN_ANALYSIS_DEPTH: 50,
        AI_MODELS_COUNT: 7,
        DATABASE_NAME: 'TirangaUltimateAI',
        DATABASE_VERSION: 1,
        WEB_TRAFFIC_ANALYSIS: true,
        REAL_TIME_UPDATES: true,
        GROQ_API_KEY: localStorage.getItem('tirangaAI_groqKey') || '',
        GROQ_API_URL: 'https://api.groq.com/openai/v1/chat/completions'
    };

    // Browser Database Manager
    class TirangaBrowserDatabase {
        constructor() {
            this.db = null;
            this.isReady = false;
            this.initDatabase();
        }

        async initDatabase() {
            return new Promise((resolve, reject) => {
                const request = indexedDB.open(CONFIG.DATABASE_NAME, CONFIG.DATABASE_VERSION);

                request.onerror = () => reject(request.error);
                request.onsuccess = () => {
                    this.db = request.result;
                    this.isReady = true;
                    console.log('🗄️ Tiranga Database initialized');
                    resolve();
                };

                request.onupgradeneeded = (event) => {
                    const db = event.target.result;

                    // Game Results Store
                    if (!db.objectStoreNames.contains('gameResults')) {
                        const gameStore = db.createObjectStore('gameResults', { keyPath: 'id', autoIncrement: true });
                        gameStore.createIndex('period', 'period', { unique: false });
                        gameStore.createIndex('timestamp', 'timestamp', { unique: false });
                        gameStore.createIndex('color', 'color', { unique: false });
                    }

                    // Pattern Analysis Store
                    if (!db.objectStoreNames.contains('patterns')) {
                        const patternStore = db.createObjectStore('patterns', { keyPath: 'id', autoIncrement: true });
                        patternStore.createIndex('type', 'type', { unique: false });
                        patternStore.createIndex('accuracy', 'accuracy', { unique: false });
                    }

                    // Web Traffic Store
                    if (!db.objectStoreNames.contains('webTraffic')) {
                        const trafficStore = db.createObjectStore('webTraffic', { keyPath: 'id', autoIncrement: true });
                        trafficStore.createIndex('url', 'url', { unique: false });
                        trafficStore.createIndex('timestamp', 'timestamp', { unique: false });
                    }

                    // Predictions Store
                    if (!db.objectStoreNames.contains('predictions')) {
                        const predStore = db.createObjectStore('predictions', { keyPath: 'id', autoIncrement: true });
                        predStore.createIndex('period', 'period', { unique: false });
                        predStore.createIndex('accuracy', 'accuracy', { unique: false });
                    }
                };
            });
        }

        async storeGameResult(result) {
            if (!this.isReady) await this.initDatabase();

            const transaction = this.db.transaction(['gameResults'], 'readwrite');
            const store = transaction.objectStore('gameResults');

            const data = {
                period: result.period,
                color: result.color,
                number: result.number,
                size: result.size,
                timestamp: Date.now(),
                capturedAt: new Date().toISOString()
            };

            return store.add(data);
        }

        async storeWebTraffic(trafficData) {
            if (!this.isReady) await this.initDatabase();

            const transaction = this.db.transaction(['webTraffic'], 'readwrite');
            const store = transaction.objectStore('webTraffic');

            return store.add({
                ...trafficData,
                timestamp: Date.now()
            });
        }

        async storePrediction(prediction) {
            if (!this.isReady) await this.initDatabase();

            const transaction = this.db.transaction(['predictions'], 'readwrite');
            const store = transaction.objectStore('predictions');

            return store.add({
                ...prediction,
                timestamp: Date.now()
            });
        }

        async getRecentResults(limit = 50) {
            if (!this.isReady) await this.initDatabase();

            return new Promise((resolve, reject) => {
                const transaction = this.db.transaction(['gameResults'], 'readonly');
                const store = transaction.objectStore('gameResults');
                const index = store.index('timestamp');

                const results = [];
                const request = index.openCursor(null, 'prev');

                request.onsuccess = (event) => {
                    const cursor = event.target.result;
                    if (cursor && results.length < limit) {
                        results.push(cursor.value);
                        cursor.continue();
                    } else {
                        resolve(results);
                    }
                };

                request.onerror = () => reject(request.error);
            });
        }

        async getPatternAccuracy() {
            if (!this.isReady) await this.initDatabase();

            return new Promise((resolve, reject) => {
                const transaction = this.db.transaction(['predictions'], 'readonly');
                const store = transaction.objectStore('predictions');

                const results = [];
                const request = store.getAll();

                request.onsuccess = () => {
                    const predictions = request.result;
                    const totalPredictions = predictions.length;
                    const correctPredictions = predictions.filter(p => p.wasCorrect).length;

                    resolve({
                        total: totalPredictions,
                        correct: correctPredictions,
                        accuracy: totalPredictions > 0 ? Math.round((correctPredictions / totalPredictions) * 100) : 0
                    });
                };

                request.onerror = () => reject(request.error);
            });
        }
    }

    // Web Traffic Monitor
    class WebTrafficMonitor {
        constructor(database) {
            this.database = database;
            this.isMonitoring = false;
            this.trafficData = [];
            this.setupInterception();
        }

        setupInterception() {
            // Intercept fetch requests
            const originalFetch = window.fetch;
            window.fetch = async (...args) => {
                const startTime = performance.now();
                const url = args[0];

                try {
                    const response = await originalFetch.apply(window, args);
                    const endTime = performance.now();

                    if (this.isGameRelated(url)) {
                        await this.captureTrafficData({
                            url: url,
                            method: args[1]?.method || 'GET',
                            status: response.status,
                            duration: endTime - startTime,
                            type: 'fetch',
                            timestamp: Date.now()
                        });
                    }

                    return response;
                } catch (error) {
                    const endTime = performance.now();

                    if (this.isGameRelated(url)) {
                        await this.captureTrafficData({
                            url: url,
                            method: args[1]?.method || 'GET',
                            status: 0,
                            duration: endTime - startTime,
                            type: 'fetch',
                            error: error.message,
                            timestamp: Date.now()
                        });
                    }

                    throw error;
                }
            };

            // Intercept XHR requests
            const originalXHROpen = XMLHttpRequest.prototype.open;
            const originalXHRSend = XMLHttpRequest.prototype.send;

            XMLHttpRequest.prototype.open = function(method, url, ...args) {
                this._tirangaData = { method, url, startTime: performance.now() };
                return originalXHROpen.apply(this, [method, url, ...args]);
            };

            XMLHttpRequest.prototype.send = function(body) {
                if (this._tirangaData && this.isGameRelated(this._tirangaData.url)) {
                    this.addEventListener('loadend', async () => {
                        const endTime = performance.now();

                        await this.captureTrafficData({
                            url: this._tirangaData.url,
                            method: this._tirangaData.method,
                            status: this.status,
                            duration: endTime - this._tirangaData.startTime,
                            type: 'xhr',
                            responseText: this.responseText?.substring(0, 200),
                            timestamp: Date.now()
                        });
                    }.bind(this));
                }

                return originalXHRSend.apply(this, [body]);
            };
        }

        isGameRelated(url) {
            const gamePatterns = [
                /tirangagame/i,
                /wingo/i,
                /lottery/i,
                /game.*result/i,
                /api.*game/i,
                /socket/i,
                /websocket/i
            ];

            return gamePatterns.some(pattern => pattern.test(url));
        }

        async captureTrafficData(data) {
            this.trafficData.push(data);

            // Keep only recent data
            if (this.trafficData.length > 100) {
                this.trafficData = this.trafficData.slice(-100);
            }

            // Store in database
            await this.database.storeWebTraffic(data);
        }

        startMonitoring() {
            this.isMonitoring = true;
            console.log('📊 Web traffic monitoring started');
        }

        getRecentTraffic() {
            return this.trafficData.slice(-20);
        }
    }

    // Ultimate Pattern Analyzer
    class UltimatePatternAnalyzer {
        constructor(database) {
            this.database = database;
            this.patterns = {
                color: [],
                number: [],
                size: [],
                time: [],
                sequence: [],
                frequency: new Map(),
                streaks: [],
                gaps: []
            };
        }

        async analyzeAllPatterns(gameHistory) {
            const recentHistory = gameHistory.slice(-CONFIG.PATTERN_ANALYSIS_DEPTH);

            if (recentHistory.length < 10) {
                return this.getBasicPrediction();
            }

            // Run all analysis models in parallel
            const analyses = await Promise.all([
                this.analyzeColorPatterns(recentHistory),
                this.analyzeNumberPatterns(recentHistory),
                this.analyzeSizePatterns(recentHistory),
                this.analyzeTimePatterns(recentHistory),
                this.analyzeSequencePatterns(recentHistory),
                this.analyzeFrequencyPatterns(recentHistory),
                this.analyzeStreakPatterns(recentHistory),
                this.analyzeGapPatterns(recentHistory),
                this.analyzeAdvancedMathPatterns(recentHistory)
            ]);

            // Combine all analyses with weighted scoring
            return this.combineAnalyses(analyses, recentHistory);
        }

        async analyzeColorPatterns(history) {
            const colors = history.map(h => h.color).filter(Boolean);
            const recent = colors.slice(-15);

            // Color frequency analysis
            const frequency = { Green: 0, Red: 0, Violet: 0 };
            recent.forEach(color => frequency[color] = (frequency[color] || 0) + 1);

            // Find least frequent color
            const leastFrequent = Object.keys(frequency).reduce((a, b) =>
                frequency[a] < frequency[b] ? a : b
            );

            // Alternating pattern detection
            let alternatingScore = 0;
            for (let i = 1; i < recent.length; i++) {
                if (recent[i] !== recent[i-1]) alternatingScore++;
            }

            const alternatingStrength = alternatingScore / (recent.length - 1);

            return {
                type: 'color',
                prediction: leastFrequent,
                confidence: 45 + (Math.abs(frequency[leastFrequent] - (recent.length / 3)) * 5),
                reasoning: `Color frequency imbalance detected. ${leastFrequent} is underrepresented.`,
                data: { frequency, alternatingStrength }
            };
        }

        async analyzeNumberPatterns(history) {
            const numbers = history.map(h => h.number).filter(n => n !== undefined);
            if (numbers.length < 5) return null;

            const recent = numbers.slice(-10);

            // Even/Odd pattern
            const evenCount = recent.filter(n => n % 2 === 0).length;
            const oddCount = recent.length - evenCount;

            // Digit sum analysis
            const digitSums = recent.map(n => String(n).split('').reduce((sum, digit) => sum + parseInt(digit), 0));
            const avgDigitSum = digitSums.reduce((sum, ds) => sum + ds, 0) / digitSums.length;

            // Predict next number range
            const predictedRange = avgDigitSum > 5 ? 'high' : 'low';
            const predictedNumber = predictedRange === 'high' ?
                [6, 7, 8, 9][Math.floor(Math.random() * 4)] :
                [0, 1, 2, 3, 4][Math.floor(Math.random() * 5)];

            return {
                type: 'number',
                prediction: predictedNumber,
                confidence: 55,
                reasoning: `Number pattern analysis suggests ${predictedRange} range`,
                data: { evenCount, oddCount, avgDigitSum, predictedRange }
            };
        }

        async analyzeSizePatterns(history) {
            const sizes = history.map(h => h.size).filter(Boolean);
            if (sizes.length < 5) return null;

            const recent = sizes.slice(-8);
            const sizeCount = { Big: 0, Small: 0 };
            recent.forEach(size => sizeCount[size] = (sizeCount[size] || 0) + 1);

            const predicted = sizeCount.Big < sizeCount.Small ? 'Big' : 'Small';

            return {
                type: 'size',
                prediction: predicted,
                confidence: 50 + Math.abs(sizeCount.Big - sizeCount.Small) * 3,
                reasoning: `Size balancing suggests ${predicted}`,
                data: sizeCount
            };
        }

        async analyzeTimePatterns(history) {
            const times = history.map(h => new Date(h.timestamp).getMinutes()).filter(t => t !== undefined);
            if (times.length < 5) return null;

            // Analyze time-based patterns
            const timeGroups = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
            times.forEach(t => {
                const group = Math.floor(t / 12); // 5 groups of 12 minutes each
                timeGroups[group] = (timeGroups[group] || 0) + 1;
            });

            return {
                type: 'time',
                confidence: 35,
                reasoning: 'Time-based pattern analysis',
                data: timeGroups
            };
        }

        async analyzeSequencePatterns(history) {
            const sequences = [];
            for (let i = 0; i < history.length - 2; i++) {
                sequences.push([
                    history[i].color,
                    history[i+1].color,
                    history[i+2].color
                ]);
            }

            // Find repeating 3-color sequences
            const sequenceMap = new Map();
            sequences.forEach(seq => {
                const key = seq.join('-');
                sequenceMap.set(key, (sequenceMap.get(key) || 0) + 1);
            });

            const mostCommon = Array.from(sequenceMap.entries())
                .sort((a, b) => b[1] - a[1])[0];

            if (mostCommon && mostCommon[1] > 1) {
                const sequence = mostCommon[0].split('-');
                const lastTwo = history.slice(-2).map(h => h.color);

                if (JSON.stringify(lastTwo) === JSON.stringify(sequence.slice(0, 2))) {
                    return {
                        type: 'sequence',
                        prediction: sequence[2],
                        confidence: 60 + mostCommon[1] * 5,
                        reasoning: `Repeating sequence pattern detected: ${mostCommon[0]}`,
                        data: { sequence, repetitions: mostCommon[1] }
                    };
                }
            }

            return null;
        }

        async analyzeFrequencyPatterns(history) {
            const colorCounts = { Green: 0, Red: 0, Violet: 0 };
            history.forEach(h => {
                if (h.color) colorCounts[h.color]++;
            });

            const total = history.length;
            const expected = total / 3;

            // Find most deviated color
            let maxDeviation = 0;
            let mostDeviated = 'Green';

            Object.keys(colorCounts).forEach(color => {
                const deviation = Math.abs(colorCounts[color] - expected);
                if (deviation > maxDeviation) {
                    maxDeviation = deviation;
                    mostDeviated = color;
                }
            });

            return {
                type: 'frequency',
                prediction: mostDeviated,
                confidence: 40 + Math.min(maxDeviation * 2, 30),
                reasoning: `Frequency deviation analysis points to ${mostDeviated}`,
                data: { colorCounts, expected, maxDeviation }
            };
        }

        async analyzeStreakPatterns(history) {
            if (history.length < 3) return null;

            const colors = history.map(h => h.color);
            const currentColor = colors[colors.length - 1];

            let streakLength = 1;
            for (let i = colors.length - 2; i >= 0; i--) {
                if (colors[i] === currentColor) {
                    streakLength++;
                } else {
                    break;
                }
            }

            // Streak break probability increases with length
            const breakProbability = Math.min(20 + (streakLength * 15), 80);

            if (breakProbability > 50) {
                const otherColors = ['Green', 'Red', 'Violet'].filter(c => c !== currentColor);
                const predicted = otherColors[Math.floor(Math.random() * otherColors.length)];

                return {
                    type: 'streak',
                    prediction: predicted,
                    confidence: breakProbability,
                    reasoning: `${currentColor} streak of ${streakLength} likely to break`,
                    data: { currentColor, streakLength, breakProbability }
                };
            }

            return null;
        }

        async analyzeGapPatterns(history) {
            const colors = history.map(h => h.color);
            const gaps = { Green: 0, Red: 0, Violet: 0 };

            // Calculate gaps since last occurrence
            ['Green', 'Red', 'Violet'].forEach(color => {
                for (let i = colors.length - 1; i >= 0; i--) {
                    if (colors[i] === color) {
                        gaps[color] = colors.length - 1 - i;
                        break;
                    }
                }
            });

            // Find color with longest gap
            const longestGapColor = Object.keys(gaps).reduce((a, b) =>
                gaps[a] > gaps[b] ? a : b
            );

            return {
                type: 'gap',
                prediction: longestGapColor,
                confidence: 35 + Math.min(gaps[longestGapColor] * 3, 25),
                reasoning: `${longestGapColor} has longest gap of ${gaps[longestGapColor]} rounds`,
                data: gaps
            };
        }

        async analyzeAdvancedMathPatterns(history) {
            const numbers = history.map(h => h.number).filter(n => n !== undefined);
            if (numbers.length < 8) return null;

            // Fibonacci-like sequence detection
            const recent = numbers.slice(-8);
            let fibLike = 0;

            for (let i = 2; i < recent.length; i++) {
                if ((recent[i-2] + recent[i-1]) % 10 === recent[i]) {
                    fibLike++;
                }
            }

            if (fibLike > 2) {
                const nextFib = (recent[recent.length-2] + recent[recent.length-1]) % 10;
                return {
                    type: 'fibonacci',
                    prediction: nextFib,
                    confidence: 45 + fibLike * 5,
                    reasoning: `Fibonacci-like pattern detected`,
                    data: { fibLike, nextFib }
                };
            }

            return null;
        }

        combineAnalyses(analyses, history) {
            const validAnalyses = analyses.filter(a => a !== null);

            if (validAnalyses.length === 0) {
                return this.getBasicPrediction();
            }

            // Weight different analysis types
            const weights = {
                color: 0.25,
                sequence: 0.20,
                streak: 0.15,
                frequency: 0.15,
                gap: 0.10,
                number: 0.08,
                size: 0.05,
                time: 0.02
            };

            // Calculate weighted scores for each color
            const colorScores = { Green: 0, Red: 0, Violet: 0 };
            let totalWeight = 0;

            validAnalyses.forEach(analysis => {
                const weight = weights[analysis.type] || 0.1;
                const confidence = analysis.confidence || 50;

                if (analysis.prediction && colorScores.hasOwnProperty(analysis.prediction)) {
                    colorScores[analysis.prediction] += (confidence * weight);
                    totalWeight += weight;
                }
            });

            // Find highest scoring color
            const predictedColor = Object.keys(colorScores).reduce((a, b) =>
                colorScores[a] > colorScores[b] ? a : b
            );

            const finalConfidence = totalWeight > 0 ?
                Math.min(Math.max(Math.round(colorScores[predictedColor] / totalWeight), 35), 85) : 50;

            return {
                predictedColor,
                confidence: finalConfidence,
                analyses: validAnalyses,
                reasoning: validAnalyses.map(a => a.reasoning).join(' | '),
                colorScores,
                totalAnalyses: validAnalyses.length
            };
        }

        getBasicPrediction() {
            const colors = ['Green', 'Red', 'Violet'];
            return {
                predictedColor: colors[Math.floor(Math.random() * 3)],
                confidence: 40,
                analyses: [],
                reasoning: 'Insufficient data for pattern analysis',
                colorScores: { Green: 33, Red: 33, Violet: 34 },
                totalAnalyses: 0
            };
        }
    }

    // Main Game Data Extractor
    class UltimateGameExtractor {
        constructor() {
            this.database = new TirangaBrowserDatabase();
            this.trafficMonitor = new WebTrafficMonitor(this.database);
            this.patternAnalyzer = new UltimatePatternAnalyzer(this.database);
            this.gameHistory = [];
            this.currentPeriod = null;
            this.timeRemaining = 0;
            this.lastPrediction = null;
            this.predictionMade = false;
            this.isExtracting = false;
        }

        async initialize() {
            await this.database.initDatabase();
            this.trafficMonitor.startMonitoring();

            // Load existing data
            this.gameHistory = await this.database.getRecentResults(100);

            console.log(`🚀 Ultimate AI initialized with ${this.gameHistory.length} historical records`);

            this.startExtraction();
        }

        startExtraction() {
            this.isExtracting = true;

            // Main extraction loop
            setInterval(() => {
                if (this.isExtracting) {
                    this.extractGameData();
                    this.checkPredictionTiming();
                }
            }, 1000);

            // Pattern analysis loop
            setInterval(() => {
                if (this.gameHistory.length > 0) {
                    this.updatePatternAnalysis();
                }
            }, 5000);

            console.log('🎯 Game extraction started - monitoring 30-second prediction window');
        }

        extractGameData() {
            try {
                // Extract current period
                const periodElement = document.querySelector('[class*="period"], [class*="Period"], .lottery-num, .game-period');
                if (periodElement) {
                    const newPeriod = periodElement.textContent.trim();
                    if (newPeriod !== this.currentPeriod) {
                        this.currentPeriod = newPeriod;
                        this.predictionMade = false;
                        console.log(`🎮 New period detected: ${newPeriod}`);
                    }
                }

                // Extract timer
                const timerElements = document.querySelectorAll('*');
                for (const element of timerElements) {
                    const text = element.textContent;
                    const timeMatch = text.match(/(\d{1,2}):(\d{2})|(\d{1,3})s/);
                    if (timeMatch && element.offsetParent !== null) {
                        if (timeMatch[3]) {
                            this.timeRemaining = parseInt(timeMatch[3]);
                        } else {
                            this.timeRemaining = parseInt(timeMatch[1]) * 60 + parseInt(timeMatch[2]);
                        }
                        break;
                    }
                }

                // Extract game results
                this.extractGameResults();

            } catch (error) {
                console.error('Extraction error:', error);
            }
        }

        extractGameResults() {
            // Look for result elements
            const resultSelectors = [
                '[class*="result"]',
                '[class*="lottery-result"]',
                '[class*="game-result"]',
                '.van-grid-item',
                '.result-item',
                '.lottery-ball',
                '.game-ball'
            ];

            resultSelectors.forEach(selector => {
                const elements = document.querySelectorAll(selector);
                elements.forEach(element => {
                    const result = this.parseResultElement(element);
                    if (result && !this.isDuplicateResult(result)) {
                        this.addGameResult(result);
                    }
                });
            });
        }

        parseResultElement(element) {
            const text = element.textContent.trim();
            const style = window.getComputedStyle(element);

            // Extract period
            const periodMatch = text.match(/(\d{14,})/);
            if (!periodMatch) return null;

            const period = periodMatch[1];

            // Extract number
            const numberMatch = text.match(/\b(\d)\b/);
            const number = numberMatch ? parseInt(numberMatch[1]) : null;

            // Determine color from style or number
            let color = null;
            const bgColor = style.backgroundColor;
            const colorClass = element.className.toLowerCase();

            if (bgColor.includes('rgb(76, 175, 80)') || colorClass.includes('green') || [1, 3, 7, 9].includes(number)) {
                color = 'Green';
            } else if (bgColor.includes('rgb(244, 67, 54)') || colorClass.includes('red') || [2, 4, 6, 8].includes(number)) {
                color = 'Red';
            } else if (bgColor.includes('rgb(156, 39, 176)') || colorClass.includes('violet') || [0, 5].includes(number)) {
                color = 'Violet';
            }

            // Determine size
            const size = (number !== null && number >= 5) ? 'Big' : 'Small';

            return {
                period,
                number,
                color,
                size,
                timestamp: Date.now(),
                extractedAt: new Date().toISOString()
            };
        }

        isDuplicateResult(result) {
            return this.gameHistory.some(existing =>
                existing.period === result.period &&
                existing.number === result.number
            );
        }

        async addGameResult(result) {
            this.gameHistory.unshift(result);

            // Keep only recent results
            if (this.gameHistory.length > 200) {
                this.gameHistory = this.gameHistory.slice(0, 200);
            }

            // Store in database
            await this.database.storeGameResult(result);

            console.log('📊 New result added:', result);

            // Update UI
            this.updateOverlayDisplay();
        }

        async checkPredictionTiming() {
            if (this.timeRemaining <= CONFIG.PREDICTION_TRIGGER_TIME &&
                this.timeRemaining > 0 &&
                !this.predictionMade &&
                this.currentPeriod) {

                console.log(`⏰ Prediction trigger at ${this.timeRemaining} seconds remaining`);
                await this.makePrediction();
                this.predictionMade = true;
            }
        }

        async makePrediction() {
            try {
                // Get pattern analysis
                const patternPrediction = await this.patternAnalyzer.analyzeAllPatterns(this.gameHistory);

                // Get AI prediction if API key available
                let aiPrediction = null;
                if (CONFIG.GROQ_API_KEY) {
                    aiPrediction = await this.getAIPrediction();
                }

                // Combine predictions
                const finalPrediction = this.combinePredictions(patternPrediction, aiPrediction);

                // Store prediction
                await this.database.storePrediction({
                    period: this.currentPeriod,
                    prediction: finalPrediction,
                    timeRemaining: this.timeRemaining,
                    confidence: finalPrediction.confidence,
                    methods: finalPrediction.methods
                });

                this.lastPrediction = finalPrediction;

                // Show prediction
                this.showPredictionNotification(finalPrediction);
                this.updateOverlayDisplay();

                console.log('🎯 Final prediction made:', finalPrediction);

            } catch (error) {
                console.error('Prediction error:', error);
            }
        }

        async getAIPrediction() {
            try {
                const recentHistory = this.gameHistory.slice(0, 20);
                const trafficData = this.trafficMonitor.getRecentTraffic();

                const prompt = this.buildAIPrompt(recentHistory, trafficData);

                const response = await fetch(CONFIG.GROQ_API_URL, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${CONFIG.GROQ_API_KEY}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        model: 'llama3-8b-8192',
                        messages: [
                            {
                                role: 'system',
                                content: 'You are an advanced AI pattern recognition expert for Tiranga WinGo game analysis. Analyze patterns in game results and web traffic data to predict the next color. Respond with JSON format: {"color": "Green/Red/Violet", "confidence": 1-100, "reasoning": "explanation"}'
                            },
                            {
                                role: 'user',
                                content: prompt
                            }
                        ],
                        max_tokens: 200,
                        temperature: 0.3
                    })
                });

                if (response.ok) {
                    const data = await response.json();
                    const aiResponse = data.choices[0]?.message?.content;

                    try {
                        const parsed = JSON.parse(aiResponse);
                        return {
                            color: parsed.color,
                            confidence: parsed.confidence,
                            reasoning: parsed.reasoning,
                            source: 'ai'
                        };
                    } catch {
                        return null;
                    }
                }

            } catch (error) {
                console.error('AI prediction error:', error);
            }

            return null;
        }

        buildAIPrompt(history, traffic) {
            const colorSequence = history.slice(0, 15).map(h => h.color).join(' -> ');
            const numberSequence = history.slice(0, 10).map(h => h.number).join(', ');
            const trafficSummary = traffic.length > 0 ?
                `Recent traffic: ${traffic.length} requests, avg response time: ${traffic.reduce((sum, t) => sum + t.duration, 0) / traffic.length}ms` :
                'No traffic data available';

            return `Analyze Tiranga WinGo game patterns:

Recent Color Sequence (newest first): ${colorSequence}
Recent Numbers: ${numberSequence}
${trafficSummary}

Current time remaining: ${this.timeRemaining} seconds
Total historical data points: ${history.length}

Analyze patterns and predict the next color (Green, Red, or Violet) with confidence percentage and reasoning.`;
        }

        combinePredictions(patternPrediction, aiPrediction) {
            const methods = ['pattern_analysis'];
            let finalColor = patternPrediction.predictedColor;
            let finalConfidence = patternPrediction.confidence;
            let reasoning = patternPrediction.reasoning;

            if (aiPrediction) {
                methods.push('ai_analysis');

                // If AI and pattern agree, boost confidence
                if (aiPrediction.color === patternPrediction.predictedColor) {
                    finalConfidence = Math.min(finalConfidence + 15, 90);
                    reasoning += ` | AI confirms: ${aiPrediction.reasoning}`;
                } else {
                    // If they disagree, use weighted average
                    const patternWeight = 0.6;
                    const aiWeight = 0.4;

                    if (aiPrediction.confidence > patternPrediction.confidence) {
                        finalColor = aiPrediction.color;
                        finalConfidence = Math.round(
                            (patternPrediction.confidence * patternWeight) +
                            (aiPrediction.confidence * aiWeight)
                        );
                    }

                    reasoning += ` | AI suggests: ${aiPrediction.color} (${aiPrediction.reasoning})`;
                }
            }

            return {
                predictedColor: finalColor,
                confidence: finalConfidence,
                reasoning: reasoning,
                methods: methods,
                patternAnalyses: patternPrediction.totalAnalyses,
                timestamp: Date.now()
            };
        }

        async updatePatternAnalysis() {
            if (this.gameHistory.length >= 10) {
                const analysis = await this.patternAnalyzer.analyzeAllPatterns(this.gameHistory);

                // Store pattern data
                await this.database.storeWebTraffic({
                    type: 'pattern_analysis',
                    data: analysis,
                    url: 'internal://pattern_analysis'
                });
            }
        }

        showPredictionNotification(prediction) {
            // Create notification
            const notification = document.createElement('div');
            notification.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                padding: 20px;
                border-radius: 15px;
                font-family: Arial, sans-serif;
                font-size: 16px;
                font-weight: bold;
                text-align: center;
                z-index: 999999;
                box-shadow: 0 10px 30px rgba(0,0,0,0.3);
                border: 2px solid #fff;
                animation: pulseGlow 2s infinite;
            `;

            // Add animation
            const style = document.createElement('style');
            style.textContent = `
                @keyframes pulseGlow {
                    0%, 100% { box-shadow: 0 0 20px rgba(102, 126, 234, 0.7); }
                    50% { box-shadow: 0 0 40px rgba(102, 126, 234, 1); }
                }
            `;
            document.head.appendChild(style);

            notification.innerHTML = `
                <div style="font-size: 14px; opacity: 0.9; margin-bottom: 10px;">🤖 ULTIMATE AI PREDICTION</div>
                <div style="font-size: 24px; margin: 10px 0;">
                    Color: <span style="color: ${this.getColorHex(prediction.predictedColor)}">${prediction.predictedColor}</span>
                </div>
                <div style="font-size: 18px; margin: 5px 0;">
                    Confidence: ${prediction.confidence}%
                </div>
                <div style="font-size: 12px; opacity: 0.8; margin-top: 10px;">
                    Time: ${this.timeRemaining}s | Methods: ${prediction.methods.length}
                </div>
            `;

            document.body.appendChild(notification);

            // Remove after 5 seconds
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.remove();
                }
            }, 5000);
        }

        getColorHex(color) {
            const colors = {
                'Green': '#4CAF50',
                'Red': '#F44336',
                'Violet': '#9C27B0'
            };
            return colors[color] || '#ffffff';
        }

        createOverlay() {
            const overlay = document.createElement('div');
            overlay.id = 'tiranga-ultimate-overlay';
            overlay.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                width: 350px;
                background: linear-gradient(135deg, #1a1a2e, #16213e, #0f3460);
                border: 2px solid #4facfe;
                border-radius: 15px;
                color: #ffffff;
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                font-size: 12px;
                z-index: 999998;
                box-shadow: 0 10px 30px rgba(79, 172, 254, 0.3);
                backdrop-filter: blur(10px);
                overflow: hidden;
                transition: all 0.3s ease;
            `;

            overlay.innerHTML = this.getOverlayContent();
            document.body.appendChild(overlay);

            // Make draggable
            this.makeDraggable(overlay);

            return overlay;
        }

        getOverlayContent() {
            const accuracy = this.gameHistory.length > 0 ?
                Math.round((this.gameHistory.filter(h => h.wasCorrect).length / this.gameHistory.length) * 100) : 0;

            return `
                <div style="background: linear-gradient(90deg, #4facfe, #00f2fe); padding: 12px; cursor: move; display: flex; justify-content: space-between; align-items: center; font-weight: bold; color: #000;">
                    <div style="display: flex; align-items: center; gap: 8px; font-size: 14px;">
                        <div style="width: 12px; height: 12px; border-radius: 50%; background: #4CAF50; animation: pulse 2s infinite;"></div>
                        ULTIMATE AI v7.0
                    </div>
                    <button onclick="this.parentElement.parentElement.style.display='none'" style="background: rgba(255,255,255,0.2); border: none; color: #000; border-radius: 50%; width: 25px; height: 25px; cursor: pointer; font-weight: bold;">×</button>
                </div>

                <div style="padding: 15px;">
                    <div style="background: rgba(79, 172, 254, 0.1); border-radius: 10px; padding: 12px; margin-bottom: 10px; text-align: center; border-left: 4px solid #4facfe;">
                        <div style="font-size: 10px; color: #4facfe; margin-bottom: 5px; text-transform: uppercase; letter-spacing: 1px;">
                            NEXT PREDICTION IN
                        </div>
                        <div style="font-size: 18px; font-weight: bold; margin: 8px 0; display: flex; align-items: center; justify-content: center; gap: 8px;">
                            ${this.timeRemaining > CONFIG.PREDICTION_TRIGGER_TIME ?
                                `${this.timeRemaining - CONFIG.PREDICTION_TRIGGER_TIME}s` :
                                'READY'}
                        </div>
                        ${this.lastPrediction ? `
                            <div style="margin-top: 10px; padding: 8px; background: rgba(0,0,0,0.2); border-radius: 5px;">
                                <div style="color: ${this.getColorHex(this.lastPrediction.predictedColor)}; font-weight: bold;">
                                    ${this.lastPrediction.predictedColor} - ${this.lastPrediction.confidence}%
                                </div>
                                <div style="font-size: 10px; opacity: 0.8; margin-top: 3px;">
                                    ${this.lastPrediction.methods.join(' + ')}
                                </div>
                            </div>
                        ` : ''}
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
                        <div style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 5px; text-align: center;">
                            <div style="font-size: 10px; color: #4facfe;">PERIOD</div>
                            <div style="font-weight: bold;">${this.currentPeriod || 'Loading...'}</div>
                        </div>
                        <div style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 5px; text-align: center;">
                            <div style="font-size: 10px; color: #4facfe;">TIME</div>
                            <div style="font-weight: bold;">${this.formatTime(this.timeRemaining)}</div>
                        </div>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 10px;">
                        <div style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 5px; text-align: center;">
                            <div style="font-size: 10px; color: #4facfe;">HISTORY</div>
                            <div style="font-weight: bold;">${this.gameHistory.length}</div>
                        </div>
                        <div style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 5px; text-align: center;">
                            <div style="font-size: 10px; color: #4facfe;">ACCURACY</div>
                            <div style="font-weight: bold;">${accuracy}%</div>
                        </div>
                        <div style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 5px; text-align: center;">
                            <div style="font-size: 10px; color: #4facfe;">TRAFFIC</div>
                            <div style="font-weight: bold;">${this.trafficMonitor.trafficData.length}</div>
                        </div>
                    </div>

                    <div style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 5px; margin-bottom: 10px;">
                        <div style="font-size: 10px; color: #4facfe; margin-bottom: 5px;">RECENT COLORS</div>
                        <div style="display: flex; gap: 3px;">
                            ${this.gameHistory.slice(0, 10).map(h =>
                                `<div style="width: 20px; height: 20px; border-radius: 50%; background: ${this.getColorHex(h.color)}; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: bold; color: white;">${h.number}</div>`
                            ).join('')}
                        </div>
                    </div>

                    <div style="text-align: center; font-size: 10px; opacity: 0.7;">
                        🤖 Ultimate AI • 30s Prediction Window • Pattern + AI Analysis
                    </div>
                </div>
            `;
        }

        formatTime(seconds) {
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            return `${mins}:${secs.toString().padStart(2, '0')}`;
        }

        updateOverlayDisplay() {
            const overlay = document.getElementById('tiranga-ultimate-overlay');
            if (overlay) {
                overlay.innerHTML = this.getOverlayContent();
            }
        }

        makeDraggable(element) {
            let isDragging = false;
            let startX, startY, startLeft, startTop;

            const header = element.querySelector('div');

            header.addEventListener('mousedown', (e) => {
                isDragging = true;
                startX = e.clientX;
                startY = e.clientY;
                startLeft = parseInt(window.getComputedStyle(element).left);
                startTop = parseInt(window.getComputedStyle(element).top);
            });

            document.addEventListener('mousemove', (e) => {
                if (isDragging) {
                    const deltaX = e.clientX - startX;
                    const deltaY = e.clientY - startY;
                    element.style.left = (startLeft + deltaX) + 'px';
                    element.style.top = (startTop + deltaY) + 'px';
                }
            });

            document.addEventListener('mouseup', () => {
                isDragging = false;
            });
        }
    }

    // Initialize Ultimate System
    let ultimateExtractor;

    async function initializeUltimateAI() {
        console.log('🚀 Tiranga Ultimate Final AI v7.0 - Initializing...');
        console.log('⏰ 30-second prediction window activated');
        console.log('🗄️ Browser database storage enabled');
        console.log('📊 Web traffic monitoring enabled');
        console.log('🧠 Advanced pattern analysis enabled');

        // Wait for page load
        await new Promise(resolve => {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', resolve);
            } else {
                resolve();
            }
        });

        // Initialize system
        ultimateExtractor = new UltimateGameExtractor();
        await ultimateExtractor.initialize();

        // Create overlay
        setTimeout(() => {
            ultimateExtractor.createOverlay();
        }, 2000);

        console.log('✅ Ultimate AI system ready - monitoring for 30-second prediction triggers');
    }

    // Start the ultimate system
    initializeUltimateAI();

})();
