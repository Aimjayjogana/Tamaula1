
import express from 'express';
import Transfer from '../models/Transfer.js';

const router = express.Router();

// Get all transfers
router.get('/', async (req, res) => {
  try {
    const transfers = await Transfer.find()
      .populate('player')
      .populate('fromClub')
      .populate('toClub')
      .sort({ createdAt: -1 });

    res.json(transfers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Create a transfer request
router.post('/', async (req, res) => {
  try {
    const { player, fromClub, toClub, reason } = req.body;

    if (!player || !toClub) {
      return res.status(400).json({
        message: 'Player and destination club are required'
      });
    }

    if (fromClub && fromClub === toClub) {
      return res.status(400).json({
        message: 'Player is already registered with this club'
      });
    }

    const transfer = await Transfer.create({
      player,
      fromClub,
      toClub,
      reason
    });

    res.status(201).json(transfer);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

export default router;
