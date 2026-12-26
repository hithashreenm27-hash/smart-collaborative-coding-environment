import React, { useState } from 'react';
import axios from 'axios';
import { v4 as uuidV4 } from 'uuid';
import toast from 'react-hot-toast';
import { Link, useNavigate } from 'react-router-dom';

const Home = () => {
    const navigate = useNavigate();

    const [roomId, setRoomId] = useState('');
    const [username, setUsername] = useState('');

const createNewRoom = async (e) => {
    e.preventDefault();

    if (!username.trim()) {
        toast.error('Please enter your username first');
        return;
    }

    const id = uuidV4();
    const cleanUsername = username.trim();

   try {
    const BACKEND_URL =
        process.env.REACT_APP_BACKEND_URL_NEW  ||
        "http://localhost:2000";

    await axios.post(`${BACKEND_URL}/api/rooms`, {
            roomId: id,
            username: cleanUsername,
        });

        setRoomId(id);

        toast.success('Created a new room');

        navigate(`/editor/${id}`, {
            state: {
                username: cleanUsername,
            },
        });
    } catch (error) {
        console.error('Room creation failed:', error);

        toast.error('Unable to create room. Please try again.');
    }
};
    const joinRoom = () => {
        if (!roomId.trim() || !username.trim()) {
            toast.error('ROOM ID & username is required');
            return;
        }

        navigate(`/editor/${roomId.trim()}`, {
            state: {
                username: username.trim(),
            },
        });
    };

    const handleInputEnter = (e) => {
        if (e.code === 'Enter') {
            joinRoom();
        }
    };

    return (
        <div className="homePageWrapper">
            <div className="formWrapper">

                <h1 className="mainTitle">
                    Smart Collaborative Coding Environment
                    <span>with AI Assistance</span>
                </h1>

                <p className="projectDescription">
                    Collaborate in real time, write and run code,
                    and get intelligent AI assistance in one environment.
                </p>

                <div className="inputGroup">

                    <div className="inputWrapper">
                        <span className="inputIcon">👥</span>

                        <input
                            type="text"
                            className="inputBox"
                            placeholder="ROOM ID"
                            onChange={(e) =>
                                setRoomId(e.target.value)
                            }
                            value={roomId}
                            onKeyUp={handleInputEnter}
                        />
                    </div>

                    <div className="inputWrapper">
                        <span className="inputIcon">👤</span>

                        <input
                            type="text"
                            className="inputBox"
                            placeholder="USERNAME"
                            onChange={(e) =>
                                setUsername(e.target.value)
                            }
                            value={username}
                            onKeyUp={handleInputEnter}
                        />
                    </div>

                    <button
                        className="btn joinBtn"
                        onClick={joinRoom}
                    >
                        Join
                    </button>

                    <div className="orDivider">
                        <span></span>
                        <p>OR</p>
                        <span></span>
                    </div>

                    <div className="createRoom">
                        <span>Don't have a room?</span>

                        <Link
                            to="#"
                            onClick={createNewRoom}
                            className="createNewBtn"
                        >
                            Create New Room
                        </Link>
                    </div>

                </div>
            </div>

            <footer>
                <h4>
                    Build by &nbsp;

                    <Link
                        to="https://github.com/hithashreenm27-hash"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Hithashree
                    </Link>
                </h4>
            </footer>
        </div>
    );
};

export default Home;