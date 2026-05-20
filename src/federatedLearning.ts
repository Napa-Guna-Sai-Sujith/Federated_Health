// Federated Learning Simulation Engine
// This implements the core concepts of federated learning for educational purposes

export interface PatientData {
  id: string;
  age: number;
  gender: 'M' | 'F';
  bloodPressure: number;
  cholesterol: number;
  bmi: number;
  smoking: boolean;
  diabetes: boolean;
  familyHistory: boolean;
  exerciseHours: number;
  riskScore: number; // 0-100
}

export interface LocalModel {
  hospitalId: string;
  hospitalName: string;
  weights: number[];
  bias: number;
  accuracy: number;
  loss: number;
  dataPoints: number;
  gradients: number[];
}

export interface GlobalModel {
  weights: number[];
  bias: number;
  round: number;
  accuracy: number;
  loss: number;
  participatingHospitals: number;
}

export interface TrainingRound {
  round: number;
  globalAccuracy: number;
  globalLoss: number;
  hospitalUpdates: LocalModel[];
  timestamp: Date;
}

// Generate synthetic patient data
export function generatePatientData(count: number, hospitalId: string): PatientData[] {
  const patients: PatientData[] = [];
  
  for (let i = 0; i < count; i++) {
    const age = Math.floor(Math.random() * 60) + 20;
    const gender = Math.random() > 0.5 ? 'M' : 'F';
    const bloodPressure = Math.floor(Math.random() * 80) + 90;
    const cholesterol = Math.floor(Math.random() * 200) + 120;
    const bmi = Math.random() * 20 + 18;
    const smoking = Math.random() > 0.7;
    const diabetes = Math.random() > 0.8;
    const familyHistory = Math.random() > 0.75;
    const exerciseHours = Math.random() * 10;
    
    // Calculate risk score based on factors
    let riskScore = 0;
    riskScore += (age - 20) * 0.5;
    riskScore += (bloodPressure - 90) * 0.3;
    riskScore += (cholesterol - 120) * 0.1;
    riskScore += (bmi - 18) * 2;
    if (smoking) riskScore += 20;
    if (diabetes) riskScore += 15;
    if (familyHistory) riskScore += 10;
    riskScore -= exerciseHours * 2;
    
    riskScore = Math.max(0, Math.min(100, riskScore));
    
    patients.push({
      id: `${hospitalId}-P${i + 1000}`,
      age,
      gender,
      bloodPressure,
      cholesterol,
      bmi,
      smoking,
      diabetes,
      familyHistory,
      exerciseHours,
      riskScore,
    });
  }
  
  return patients;
}

// Simple neural network layer simulation
export class FederatedLearningEngine {
  globalModel: GlobalModel;
  hospitals: Map<string, LocalModel>;
  trainingHistory: TrainingRound[];
  currentRound: number;
  isTraining: boolean;
  
  constructor() {
    // Initialize global model with random weights
    this.globalModel = {
      weights: Array(9).fill(0).map(() => Math.random() * 0.1),
      bias: Math.random() * 0.1,
      round: 0,
      accuracy: 50,
      loss: 1.0,
      participatingHospitals: 0,
    };
    
    this.hospitals = new Map();
    this.trainingHistory = [];
    this.currentRound = 0;
    this.isTraining = false;
  }
  
  registerHospital(hospitalId: string, hospitalName: string) {
    this.hospitals.set(hospitalId, {
      hospitalId,
      hospitalName,
      weights: [...this.globalModel.weights],
      bias: this.globalModel.bias,
      accuracy: 0,
      loss: 1.0,
      dataPoints: 0,
      gradients: Array(9).fill(0),
    });
  }
  
  // Simulate forward pass
  private predict(patient: PatientData, weights: number[], bias: number): number {
    const features = [
      patient.age / 100,
      patient.gender === 'M' ? 1 : 0,
      patient.bloodPressure / 200,
      patient.cholesterol / 400,
      patient.bmi / 50,
      patient.smoking ? 1 : 0,
      patient.diabetes ? 1 : 0,
      patient.familyHistory ? 1 : 0,
      patient.exerciseHours / 10,
    ];
    
    let prediction = bias;
    for (let i = 0; i < features.length; i++) {
      prediction += features[i] * weights[i];
    }
    
    return Math.max(0, Math.min(100, prediction * 100));
  }
  
  // Simulate local training
  private trainLocal(hospitalId: string, patients: PatientData[]): LocalModel {
    const hospital = this.hospitals.get(hospitalId)!;
    const learningRate = 0.01;
    const epochs = 5;
    
    let weights = [...hospital.weights];
    let bias = hospital.bias;
    
    // Simulate SGD training
    for (let epoch = 0; epoch < epochs; epoch++) {
      let totalLoss = 0;
      
      for (const patient of patients) {
        const prediction = this.predict(patient, weights, bias);
        const error = prediction - patient.riskScore;
        totalLoss += error * error;
        
        // Update weights (simplified gradient descent)
        const features = [
          patient.age / 100,
          patient.gender === 'M' ? 1 : 0,
          patient.bloodPressure / 200,
          patient.cholesterol / 400,
          patient.bmi / 50,
          patient.smoking ? 1 : 0,
          patient.diabetes ? 1 : 0,
          patient.familyHistory ? 1 : 0,
          patient.exerciseHours / 10,
        ];
        
        for (let i = 0; i < weights.length; i++) {
          weights[i] -= learningRate * error * features[i] / 100;
        }
        bias -= learningRate * error / 100;
      }
    }
    
    // Calculate accuracy
    let correct = 0;
    for (const patient of patients) {
      const prediction = this.predict(patient, weights, bias);
      if (Math.abs(prediction - patient.riskScore) < 10) {
        correct++;
      }
    }
    
    const accuracy = (correct / patients.length) * 100;
    const finalLoss = patients.reduce((sum, p) => {
      const pred = this.predict(p, weights, bias);
      return sum + Math.pow(pred - p.riskScore, 2);
    }, 0) / patients.length;
    
    // Calculate gradients (weight changes)
    const gradients = weights.map((w, i) => w - hospital.weights[i]);
    
    return {
      ...hospital,
      weights,
      bias,
      accuracy,
      loss: finalLoss / 10000,
      dataPoints: patients.length,
      gradients,
    };
  }
  
  // Federated Averaging (FedAvg algorithm)
  private aggregateModels(updates: LocalModel[]): GlobalModel {
    const totalDataPoints = updates.reduce((sum, u) => sum + u.dataPoints, 0);
    
    // Weighted average of weights
    const newWeights = Array(9).fill(0);
    let newBias = 0;
    let totalAccuracy = 0;
    let totalLoss = 0;
    
    for (const update of updates) {
      const weight = update.dataPoints / totalDataPoints;
      
      for (let i = 0; i < newWeights.length; i++) {
        newWeights[i] += update.weights[i] * weight;
      }
      
      newBias += update.bias * weight;
      totalAccuracy += update.accuracy * weight;
      totalLoss += update.loss * weight;
    }
    
    return {
      weights: newWeights,
      bias: newBias,
      round: this.currentRound + 1,
      accuracy: totalAccuracy,
      loss: totalLoss,
      participatingHospitals: updates.length,
    };
  }
  
  // Execute one round of federated learning
  async executeRound(hospitalData: Map<string, PatientData[]>): Promise<TrainingRound> {
    this.isTraining = true;
    
    // Step 1: Distribute global model to hospitals
    const localUpdates: LocalModel[] = [];
    
    // Step 2: Local training at each hospital
    for (const [hospitalId, patients] of hospitalData) {
      const update = this.trainLocal(hospitalId, patients);
      localUpdates.push(update);
    }
    
    // Step 3: Secure aggregation
    const newGlobalModel = this.aggregateModels(localUpdates);
    
    // Step 4: Update global model
    this.globalModel = newGlobalModel;
    this.currentRound++;
    
    // Update local models with new global model
    for (const [hospitalId, hospital] of this.hospitals) {
      this.hospitals.set(hospitalId, {
        ...hospital,
        weights: [...newGlobalModel.weights],
        bias: newGlobalModel.bias,
      });
    }
    
    const round: TrainingRound = {
      round: this.currentRound,
      globalAccuracy: newGlobalModel.accuracy,
      globalLoss: newGlobalModel.loss,
      hospitalUpdates: localUpdates,
      timestamp: new Date(),
    };
    
    this.trainingHistory.push(round);
    this.isTraining = false;
    
    return round;
  }
  
  predictRisk(patient: PatientData): { risk: number; confidence: number } {
    const prediction = this.predict(patient, this.globalModel.weights, this.globalModel.bias);
    const confidence = this.globalModel.accuracy;
    
    return { risk: prediction, confidence };
  }
}

// Initialize demo data
export const DEMO_HOSPITALS = [
  { id: 'h1', name: 'Mayo Clinic', location: 'Rochester, MN', patientCount: 15420 },
  { id: 'h2', name: 'Cleveland Clinic', location: 'Cleveland, OH', patientCount: 12890 },
  { id: 'h3', name: 'Johns Hopkins', location: 'Baltimore, MD', patientCount: 9876 },
  { id: 'h4', name: 'Mass General', location: 'Boston, MA', patientCount: 11234 },
  { id: 'h5', name: 'UCSF Medical', location: 'San Francisco, CA', patientCount: 8765 },
];

// Create singleton instance
export const federatedEngine = new FederatedLearningEngine();

// Initialize hospitals
DEMO_HOSPITALS.forEach(h => {
  federatedEngine.registerHospital(h.id, h.name);
});
