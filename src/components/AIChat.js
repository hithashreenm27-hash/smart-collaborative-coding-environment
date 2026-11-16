import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';

const AIChat = ({ code, language }) => {
    const [messages, setMessages] = useState([
        {
            sender: 'ai',
            text: 'Hi! I’m your AI coding assistant. Ask me to explain, debug, review, or improve your code.'
        }
    ]);

    const [input, setInput] = useState('');

    const sendMessage = async (messageText = input) => {
        if (messageText.trim() === '') return;

        const userMessage = {
            sender: 'user',
            text: messageText
        };

        setMessages((prevMessages) => [
            ...prevMessages,
            userMessage
        ]);

        setInput('');

        try {
           const BACKEND_URL =
    process.env.REACT_APP_BACKEND_URL ||
    "http://localhost:2000";

const response = await fetch(`${BACKEND_URL}/ai/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
    message: messageText,
    code: code || '',
    language: language || '',
}),
            });

            const data = await response.json();

            const aiMessage = {
                sender: 'ai',
                text: data.reply || data.error || 'Sorry, I could not get a response.',
            };

            setMessages((prevMessages) => [
                ...prevMessages,
                aiMessage,
            ]);
        } catch (error) {
            console.error('AI Chat Error:', error);

            setMessages((prevMessages) => [
                ...prevMessages,
                {
                    sender: 'ai',
                    text: 'Unable to connect to the AI server.',
                },
            ]);
        }
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    return (
        <div className="aiChat">

            <div className="aiChatHeader">
                <div className="aiHeaderLeft">
                    <div className="aiAvatar">
                        ✦
                    </div>

                    <div>
                        <h3>AI Assistant</h3>

                        <div className="aiStatus">
                            <span className="statusDot"></span>
                            Ready to assist
                        </div>
                    </div>
                </div>

                <button className="newChatBtn" title="New Chat">
                    ↻
                </button>
            </div>

            <div className="chatMessages">

                {messages.map((message, index) => (
                    <div
                        key={index}
                        className={`messageRow ${message.sender}`}
                    >
                        {message.sender === 'ai' && (
                            <div className="messageAvatar">
                                ✦
                            </div>
                        )}

                        <div className={
                            message.sender === 'user'
                                ? 'userMessage'
                                : 'aiMessage'
                        }>
 {message.sender === 'ai' ? (
    <ReactMarkdown>{message.text}</ReactMarkdown>
) : (
    message.text
)
}                          
                        </div>
                    </div>
                ))}

                {messages.length === 1 && (
                    <div className="suggestions">
                        <p>Try asking:</p>

                        <button onClick={() => sendMessage('Explain this code')}>
                            Explain this code
                        </button>

                        <button onClick={() => sendMessage('Find errors in my code')}>
                            Find errors
                        </button>

                        <button onClick={() => sendMessage('Suggest improvements')}>
                            Improve my code
                        </button>

                        <button onClick={() => sendMessage('Generate code for this problem')}>
                            Generate code
                        </button>
                    </div>
                )}
            </div>

            <div className="chatInputArea">
                <div className="chatInput">
                    <input
                        type="text"
                        placeholder="Ask AI anything about your code..."
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyPress}
                    />

                    <button
    className="sendButton"
    onClick={() => sendMessage()}
    title="Send message"
>
    ↑
</button>
                </div>

                <p className="chatFooter">
                    AI can make mistakes. Review generated suggestions.
                </p>
            </div>

        </div>
    );
};

export default AIChat;