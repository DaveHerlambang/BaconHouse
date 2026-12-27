import Constants from 'expo-constants';
import pkg from '../../package.json';

export const APP_NAME = 'BaconHouse';
export const APP_VERSION: string = Constants.expoConfig?.version ?? pkg.version ?? '0.1.0';
