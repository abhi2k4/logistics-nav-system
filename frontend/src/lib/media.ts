import plainsImg from '../assets/corridor-plains.jpg'
import rainImg from '../assets/corridor-rain.jpg'
import snowImg from '../assets/corridor-snow.jpg'
import windImg from '../assets/corridor-wind.jpg'
import type { WeatherConditionKind } from '../types/routing'

export const CORRIDOR_IMAGES = {
  plains: plainsImg,
  snow: snowImg,
  rain: rainImg,
  wind: windImg,
} as const

export function getWeatherImage(kind: WeatherConditionKind): {
  src: string
  alt: string
  caption: string
} {
  switch (kind) {
    case 'snow':
      return {
        src: snowImg,
        alt: 'Semi-truck driving through a winter mountain interstate pass',
        caption: 'Snow advisory along high-elevation corridor',
      }
    case 'rain':
      return {
        src: rainImg,
        alt: 'Freight semi-truck navigating a rain-slicked highway under storm clouds',
        caption: 'Active precipitation corridor detected',
      }
    case 'wind':
      return {
        src: windImg,
        alt: 'Aerial view of an interstate highway across open high desert plateau',
        caption: 'Exposed crosswind segments ahead',
      }
    case 'clear':
    default:
      return {
        src: plainsImg,
        alt: 'Class 8 semi-truck rolling across a clear interstate highway',
        caption: 'Clear highway visibility across corridor',
      }
  }
}
