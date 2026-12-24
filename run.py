"""TwinMind AI - Application Entry Point & Web Server Launcher."""

import uvicorn
import webbrowser
import threading
import time
import sys
import os

def open_browser():
    time.sleep(1.5)
    print(">> Launching TwinMind AI Web Dashboard in your browser...")
    webbrowser.open("http://127.0.0.1:8000/")
if __name__ == "__main__":
    print("=" * 70)
    print("  TwinMind AI - Autonomous Digital Twin Intelligence Platform")
    print("=" * 70)
    print(">> Initializing Coupled Physics Engines & AI Prognostic Core...")
    print(">> Serving Live WebSockets & REST APIs on http://127.0.0.1:8000/")
    print("=" * 70)
    
    # Auto launch browser in background thread
    threading.Thread(target=open_browser, daemon=True).start()
    
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=False, log_level="info")
