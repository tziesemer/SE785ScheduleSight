/**
 * @fileoverview Controller for managing workstations, their priority, and category tags.
 * @module controllers/workStationController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.5
 */

import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Workstation } from '../models/Workstation';
import { recordAudit } from '../utils/auditTrail';

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const createWorkstation = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, priorityOrder, categoryTags } = req.body;
    const trimmedName = typeof name === 'string' ? name.trim() : '';

    if (!trimmedName) {
      res.status(400).json({ message: 'Workstation name is required.' });
      return;
    }

    // Enforce unique workstation name within organization (POST-2)
    const duplicate = await Workstation.findOne({
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
    }).lean();

    if (duplicate) {
      res.status(409).json({ message: `Workstation "${trimmedName}" already exists.` });
      return;
    }

    const newWorkstation = new Workstation({
      name: trimmedName,
      priorityOrder,
      categoryTags,
    });
    await newWorkstation.save();

    await recordAudit(req, {
      action: 'create',
      resourceType: 'Workstation',
      resourceId: String(newWorkstation._id),
      after: newWorkstation,
    });

    res.status(201).json(newWorkstation);
  } catch (error: any) {
    if (error?.code === 11000) {
      res.status(409).json({ message: 'A workstation with this name already exists.' });
      return;
    }
    res.status(500).json({ message: 'Failed to create workstation' });
  }
};

export const getWorkstations = async (_req: Request, res: Response): Promise<void> => {
  try {
    const workstations = await Workstation.find().sort({ priorityOrder: 1 });
    res.status(200).json(workstations);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch workstations' });
  }
};

export const getWorkstationById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const workstation = await Workstation.findById(id);
    if (!workstation) {
      res.status(404).json({ message: 'Workstation not found' });
      return;
    }
    res.status(200).json(workstation);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch workstation' });
  }
};

export const updateWorkstation = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, priorityOrder, categoryTags } = req.body;

    const updates: Record<string, any> = {};
    if (name !== undefined) {
      const trimmedName = typeof name === 'string' ? name.trim() : '';
      if (!trimmedName) {
        res.status(400).json({ message: 'Workstation name cannot be empty.' });
        return;
      }

      const duplicate = await Workstation.findOne({
        _id: { $ne: id },
        name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
      }).lean();

      if (duplicate) {
        res.status(409).json({ message: `Workstation "${trimmedName}" already exists.` });
        return;
      }
      updates.name = trimmedName;
    }
    if (priorityOrder !== undefined) updates.priorityOrder = priorityOrder;
    if (categoryTags !== undefined) updates.categoryTags = categoryTags;

    const previousWorkstation = await Workstation.findById(id).lean();
    if (!previousWorkstation) {
      res.status(404).json({ message: 'Workstation not found' });
      return;
    }

    const workstation = await Workstation.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    await recordAudit(req, {
      action: 'update',
      resourceType: 'Workstation',
      resourceId: String(workstation!._id),
      before: previousWorkstation,
      after: workstation,
    });

    res.status(200).json(workstation);
  } catch (error: any) {
    if (error?.code === 11000) {
      res.status(409).json({ message: 'A workstation with this name already exists.' });
      return;
    }
    res.status(500).json({ message: 'Failed to update workstation' });
  }
};

export const reorderWorkstations = async (req: Request, res: Response): Promise<void> => {
  try {
    const { orderedIds } = req.body;

    if (!Array.isArray(orderedIds) || !orderedIds.every((id) => mongoose.Types.ObjectId.isValid(id))) {
      res.status(400).json({ error: 'orderedIds must be an array of workstation ids' });
      return;
    }

    const operations = orderedIds.map((id: string, index: number) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { priorityOrder: index + 1 } },
      },
    }));

    await Workstation.bulkWrite(operations);

    const workstations = await Workstation.find().sort({ priorityOrder: 1 });
    res.status(200).json(workstations);
  } catch (error) {
    res.status(500).json({ error: 'Failed to reorder workstations' });
  }
};

export const deleteWorkstation = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const workstation = await Workstation.findByIdAndDelete(id);
    if (!workstation) {
      res.status(404).json({ message: 'Workstation not found' });
      return;
    }
    await recordAudit(req, {
      action: 'delete',
      resourceType: 'Workstation',
      resourceId: String(workstation._id),
      before: workstation,
    });
    res.status(200).json({ message: 'Workstation deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete workstation' });
  }
};