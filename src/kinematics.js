import {Quaternion,Vector3} from 'three'
import {clamp} from './build.js'

const down=new Vector3(0,-1,0)
const axis=new Vector3(),bend=new Vector3(),joint=new Vector3(),tip=new Vector3()
const inverse=new Quaternion()

// Target and pole are in the parent's coordinates. All segments in these
// rigs hang along local -Y at rest. Solve in that plane without stretching
// a sleeve, even when the target briefly leaves the reachable workspace.
export function reach(upper,lower,length,target,pole){
  const a=-lower.position.y,b=length
  axis.subVectors(target,upper.position)
  const radius=clamp(axis.length(),Math.abs(a-b)+.00001,a+b-.00001)
  if(axis.lengthSq()<1e-12)axis.copy(down)
  else axis.normalize()
  bend.copy(pole).addScaledVector(axis,-axis.dot(pole))
  if(bend.lengthSq()<1e-8){
    bend.set(Math.abs(axis.x)<.9?1:0,Math.abs(axis.x)<.9?0:1,0)
    bend.addScaledVector(axis,-axis.dot(bend))
  }
  const along=(a*a+radius*radius-b*b)/(2*radius)
  joint.copy(axis).multiplyScalar(along).addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,a*a-along*along)))
  tip.copy(axis).multiplyScalar(radius).sub(joint)
  upper.quaternion.setFromUnitVectors(down,joint.normalize())
  tip.applyQuaternion(inverse.copy(upper.quaternion).invert())
  lower.quaternion.setFromUnitVectors(down,tip.normalize())
}
