const mongoose = require('mongoose');

const participantSchema = new mongoose.Schema(
    {
        username: {
            type: String,
            required: true,
            trim: true,
        },

        socketId: {
            type: String,
            default: '',
        },

        joinedAt: {
            type: Date,
            default: Date.now,
        },

        leftAt: {
            type: Date,
            default: null,
        },
    },
    {
        _id: false,
    }
);

const roomSchema = new mongoose.Schema(
    {
        roomId: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },

        createdBy: {
            type: String,
            required: true,
            trim: true,
        },

        createdAt: {
            type: Date,
            default: Date.now,
        },

        latestCode: {
            type: String,
            default: '',
        },

        language: {
            type: String,
            default: 'javascript',
        },

        participants: {
            type: [participantSchema],
            default: [],
        },
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model('Room', roomSchema);