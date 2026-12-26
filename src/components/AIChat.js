
import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';

const BACKEND_URL =
    process.env.REACT_APP_BACKEND_URL ||
    'http://localhost:2000';

const AIChat = ({ code, language }) => {
    const [messages, setMessages] = useState([
        {
            sender: 'ai',
            text: 'Hi! I’m your AI coding assistant. Ask me to explain, debug, review, or improve your code.'
        }
    ]);

    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const sendMessage = async (messageText = input) => {
        if (!messageText.trim() || isLoading) return;

        setMessages(prev => [
            ...prev,
            {
                sender: 'user',
                text: messageText
            },
            {
                sender: 'ai',
                text: ''
            }
        ]);

        setInput('');
        setIsLoading(true);

        try {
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

            if (!response.ok) {
                let errorMessage = 'AI service is temporarily unavailable.';

                try {
                    const data = await response.json();
                    errorMessage = data.error || errorMessage;
                } catch (e) {}

                throw new Error(errorMessage);
            }

            if (!response.body) {
                throw new Error('Streaming is not supported by this response.');
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();

            let fullResponse = '';

            while (true) {
                const { value, done } = await reader.read();

                if (done) break;

                fullResponse += decoder.decode(value, {
                    stream: true
                });

                setMessages(prev => {
                    const updated = [...prev];
                    updated[updated.length - 1] = {
                        sender: 'ai',
                        text: fullResponse
                    };
                    return updated;
                });
            }

            fullResponse += decoder.decode();

            setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = {
                    sender: 'ai',
                    text: fullResponse || 'No response generated.'
                };
                return updated;
            });

        } catch (error) {
            console.error('AI Chat Error:', error);

            setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = {
                    sender: 'ai',
                    text: error.message || 'Unable to connect to the AI server.'
                };
                return updated;
            });

        } finally {
            setIsLoading(false);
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
                    <div className="aiAvatar">✦</div>

                    <div>
                        <h3>AI Assistant</h3>

                        <div className="aiStatus">
                            <span className="statusDot"></span>
                            {isLoading ? 'Generating response...' : 'Ready to assist'}
                        </div>
                    </div>
                </div>

                <button
                    className="newChatBtn"
                    title="New Chat"
                    onClick={() => {
                        if (!isLoading) {
                            setMessages([
                                {
                                    sender: 'ai',
                                    text: 'Hi! I’m your AI coding assistant. Ask me to explain, debug, review, or improve your code.'
                                }
                            ]);
                            setInput('');
                        }
                    }}
                >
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
                            <div className="messageAvatar">✦</div>
                        )}

                        <div className={
                            message.sender === 'user'
                                ? 'userMessage'
                                : 'aiMessage'
                        }>
                            {message.sender === 'ai' ? (
                                message.text ? (
                                    <ReactMarkdown>
                                        {message.text}
                                    </ReactMarkdown>
                                ) : (
                                    <span>Thinking...</span>
                                )
                            ) : (
                                message.text
                            )}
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
                        disabled={isLoading}
                    />

                    <button
                        className="sendButton"
                        onClick={() => sendMessage()}
                        title="Send message"
                        disabled={isLoading}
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
