/**
 * @fileoverview Controller for managing workstations, their priority, and category tags.
 * @module controllers/workStationController.ts
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.4
 */



import { Request, Response } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Workstation } from '../models/Workstation';
import { recordAudit } from '../utils/auditTrail';

export const createWorkstation = async (req: Request, res: Response) => {
    try {
        const { name, priorityOrder, categoryTags } = req.body;
        const newWorkstation = new Workstation({ name, priorityOrder, categoryTags });
        await newWorkstation.save();
        await recordAudit(req, {
            action: 'create',
            resourceType: 'Workstation',
            resourceId: String(newWorkstation._id),
            after: newWorkstation,
        });
        res.status(201).json(newWorkstation);
    } catch (error) {
        res.status(500).json({ message: 'Failed to create workstation' });
    }
};

export const getWorkstations = async (req: Request, res: Response) => {
    try {
        const workstations = await Workstation.find();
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
        const previousWorkstation = await Workstation.findById(id).lean();
        const workstation = await Workstation.findByIdAndUpdate(
            id,
            { name, priorityOrder, categoryTags },
            { new: true }
        );
        if (!workstation) {
            res.status(404).json({ message: 'Workstation not found' });
            return;
        }
        await recordAudit(req, {
            action: 'update',
            resourceType: 'Workstation',
            resourceId: String(workstation._id),
            before: previousWorkstation,
            after: workstation,
        });
        res.status(200).json(workstation);
    } catch (error) {
        res.status(500).json({ message: 'Failed to update workstation' });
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
