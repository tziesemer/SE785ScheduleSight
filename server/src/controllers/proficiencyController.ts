/**
 * @fileoverview Controller for managing proficiency levels and skills.
 * @module controllers/proficiencyController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Proficiency } from '../models/Proficiency';
import { Worker } from '../models/Profiles';
import { recordAudit } from '../utils/auditTrail';

// ==========================================
// 1. Create a Proficiency
// POST /api/proficiencies
// ==========================================
export const createProficiency = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ message: 'A valid proficiency name is required.' });
      return;
    }

    const newProficiency = await Proficiency.create({
      name: name.trim()
    });

    await recordAudit(req, {
      action: 'create',
      resourceType: 'Proficiency',
      resourceId: String(newProficiency._id),
      after: newProficiency,
    });

    res.status(201).json(newProficiency);
  } catch (error: any) {
    // Catch unique index violation (duplicate name)
    if (error.code === 11000) {
      res.status(409).json({ message: 'A proficiency with this name already exists.' });
      return;
    }
    console.error('Error creating proficiency:', error);
    res.status(500).json({ message: 'Failed to create proficiency.' });
  }
};

// ==========================================
// 2. Get All Proficiencies (with search & optional pagination)
// GET /api/proficiencies?search=cad&all=true
// ==========================================
export const getProficiencies = async (req: Request, res: Response): Promise<void> => {
  try {
    const { search, all, page = 1, limit = 50 } = req.query;

    const query: Record<string, any> = {};

    if (search) {
      query.name = new RegExp(String(search).trim(), 'i');
    }

    // Return unpaginated list if ?all or ?all=true is passed (ideal for dropdowns/select menus)
    const showAll = all !== undefined && all !== 'false';
    if (showAll) {
      const proficiencies = await Proficiency.find(query).sort({ name: 1 }).lean();
      res.status(200).json({ count: proficiencies.length, proficiencies });
      return;
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Math.min(100, Number(limit)));
    const skip = (pageNum - 1) * limitNum;

    const [proficiencies, total] = await Promise.all([
      Proficiency.find(query).sort({ name: 1 }).skip(skip).limit(limitNum).lean(),
      Proficiency.countDocuments(query)
    ]);

    res.status(200).json({
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      count: proficiencies.length,
      proficiencies
    });
  } catch (error: any) {
    console.error('Error fetching proficiencies:', error);
    res.status(500).json({ message: 'Failed to retrieve proficiencies.' });
  }
};

// ==========================================
// 3. Get Proficiency by ID
// GET /api/proficiencies/:id
// ==========================================
export const getProficiencyById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: 'Invalid proficiency ID format.' });
      return;
    }

    const proficiency = await Proficiency.findById(id).lean();
    if (!proficiency) {
      res.status(404).json({ message: 'Proficiency not found.' });
      return;
    }

    res.status(200).json(proficiency);
  } catch (error: any) {
    console.error('Error fetching proficiency by ID:', error);
    res.status(500).json({ message: 'Failed to retrieve proficiency.' });
  }
};

// ==========================================
// 4. Update Proficiency
// PUT /api/proficiencies/:id
// ==========================================
export const updateProficiency = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: 'Invalid proficiency ID format.' });
      return;
    }

    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ message: 'A valid proficiency name is required.' });
      return;
    }

    const previousProficiency = await Proficiency.findById(id).lean();
    const updatedProficiency = await Proficiency.findByIdAndUpdate(
      id,
      { name: name.trim() },
      { new: true, runValidators: true }
    );

    if (!updatedProficiency) {
      res.status(404).json({ message: 'Proficiency not found.' });
      return;
    }

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Proficiency',
      resourceId: String(updatedProficiency._id),
      before: previousProficiency,
      after: updatedProficiency,
    });

    res.status(200).json(updatedProficiency);
  } catch (error: any) {
    if (error.code === 11000) {
      res.status(409).json({ message: 'A proficiency with this name already exists.' });
      return;
    }
    console.error('Error updating proficiency:', error);
    res.status(500).json({ message: 'Failed to update proficiency.' });
  }
};

// ==========================================
// 5. Delete Proficiency
// DELETE /api/proficiencies/:id
// ==========================================
export const deleteProficiency = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: 'Invalid proficiency ID format.' });
      return;
    }

    // Safety check: Prevent deleting if any worker still uses this proficiency
    const workersAssignedCount = await Worker.countDocuments({ proficiencies: id });
    if (workersAssignedCount > 0) {
      res.status(409).json({
        message: `Cannot delete proficiency. It is currently assigned to ${workersAssignedCount} worker(s).`
      });
      return;
    }

    const deleted = await Proficiency.findByIdAndDelete(id);
    if (!deleted) {
      res.status(404).json({ message: 'Proficiency not found.' });
      return;
    }

    await recordAudit(req, {
      action: 'delete',
      resourceType: 'Proficiency',
      resourceId: String(deleted._id),
      before: deleted,
    });

    res.status(200).json({ message: 'Proficiency deleted successfully.' });
  } catch (error: any) {
    console.error('Error deleting proficiency:', error);
    res.status(500).json({ message: 'Failed to delete proficiency.' });
  }
};