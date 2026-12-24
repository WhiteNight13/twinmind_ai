/**
 * TwinMind AI - Voice Assistant & Conversational Industrial Copilot
 */

class VoiceCopilot {
    constructor() {
        this.msgContainer = document.getElementById('copilot-messages');
        this.inputField = document.getElementById('copilot-input');
        this.micBtn = document.getElementById('mic-btn');
        this.voiceToggle = document.getElementById('voice-speech-toggle');

        this.recognition = null;
        this.isListening = false;
        this.isVoiceEnabled = true;

        this.initSpeechRecognition();
        this.initEventListeners();
    }

    initSpeechRecognition() {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRec) {
            this.recognition = new SpeechRec();
            this.recognition.continuous = false;
            this.recognition.interimResults = false;
            this.recognition.lang = 'en-US';

            this.recognition.onstart = () => {
                this.isListening = true;
                if (this.micBtn) this.micBtn.classList.add('listening');
            };

            this.recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                if (this.inputField) this.inputField.value = transcript;
                this.sendMessage(transcript);
            };

            this.recognition.onerror = (e) => {
                console.warn("Speech recognition error:", e);
                this.stopListening();
            };

            this.recognition.onend = () => {
                this.stopListening();
            };
        }
    }

    toggleListening() {
        if (!this.recognition) {
            alert("Speech recognition is not supported in this browser. You can type queries directly.");
            return;
        }
        if (this.isListening) {
            this.stopListening();
        } else {
            try {
                this.recognition.start();
            } catch (e) {
                console.warn(e);
            }
        }
    }

    stopListening() {
        this.isListening = false;
        if (this.micBtn) this.micBtn.classList.remove('listening');
        if (this.recognition) {
            try { this.recognition.stop(); } catch (e) {}
        }
    }

    initEventListeners() {
        if (this.inputField) {
            this.inputField.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    this.sendMessage(this.inputField.value);
                }
            });
        }

        if (this.micBtn) {
            this.micBtn.addEventListener('click', () => this.toggleListening());
        }

        // Quick prompt chips
        document.querySelectorAll('.chip-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const query = btn.getAttribute('data-prompt') || btn.innerText;
                this.sendMessage(query);
            });
        });
    }

    async sendMessage(text) {
        if (!text || !text.trim()) return;
        const query = text.trim();
        if (this.inputField) this.inputField.value = '';

        // Append User Message
        this.appendMessage('user', query);

        // Get current active asset
        const activeAssetBtn = document.querySelector('.fleet-btn.active');
        const activeAssetId = activeAssetBtn ? activeAssetBtn.getAttribute('data-asset') : 'motor_01';

        try {
            const res = await fetch('/api/copilot/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    query: query,
                    active_asset_id: activeAssetId
                })
            });

            const data = await res.json();
            this.appendMessage('ai', data.answer || "Query processed.");

            // Voice Speech Synthesis
            if (this.isVoiceEnabled && 'speechSynthesis' in window) {
                this.speak(data.answer);
            }

        } catch (err) {
            this.appendMessage('ai', "Error communicating with TwinMind AI backend service.");
        }
    }

    appendMessage(sender, text) {
        if (!this.msgContainer) return;
        const bubble = document.createElement('div');
        bubble.className = `msg-bubble msg-${sender}`;
        bubble.innerText = text;
        this.msgContainer.appendChild(bubble);
        this.msgContainer.scrollTop = this.msgContainer.scrollHeight;
    }

    speak(text) {
        if (!text) return;
        window.speechSynthesis.cancel(); // Stop any pending utterance
        // Clean markdown/newlines for speech
        const cleanText = text.replace(/[\*\#\_➔🚨]/g, '').replace(/\n+/g, '. ');
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.rate = 1.05;
        utterance.pitch = 1.0;
        window.speechSynthesis.speak(utterance);
    }
}
