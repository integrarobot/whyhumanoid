// Modified Ammo bindings: Bullet 3.27, float64 and source scalar joint armature.
#include "btBulletDynamicsCommon.h"
#include <cmath>
#include "BulletCollision/CollisionDispatch/btGhostObject.h"
#include "BulletCollision/CollisionShapes/btConvexPolyhedron.h"
#include "BulletCollision/CollisionShapes/btHeightfieldTerrainShape.h"
#include "BulletCollision/CollisionShapes/btShapeHull.h"
#include "BulletDynamics/Character/btKinematicCharacterController.h"
#include "BulletSoftBody/btDefaultSoftBodySolver.h"
#include "BulletSoftBody/btSoftBody.h"
#include "BulletSoftBody/btSoftBodyHelpers.h"
#include "BulletSoftBody/btSoftBodyRigidBodyCollisionConfiguration.h"
#include "BulletSoftBody/btSoftRigidDynamicsWorld.h"
#include "BulletCollision/Gimpact/btGImpactCollisionAlgorithm.h"
#include "BulletCollision/Gimpact/btGImpactShape.h"

//Web IDL doesn't seem to support C++ templates so this is the best we can do
//https://stackoverflow.com/questions/42517010/is-there-a-way-to-create-webidl-bindings-for-c-templated-types#comment82966925_42517010
typedef btAlignedObjectArray<btVector3> btVector3Array;
typedef btAlignedObjectArray<btFace> btFaceArray;
typedef btAlignedObjectArray<int> btIntArray;
typedef btAlignedObjectArray<btIndexedMesh> btIndexedMeshArray;
typedef btAlignedObjectArray<const btCollisionObject*> btConstCollisionObjectArray;
typedef btAlignedObjectArray<btScalar> btScalarArray;
#include "BulletDynamics/MLCPSolvers/btMLCPSolver.h"
#include "BulletDynamics/MLCPSolvers/btDantzigSolver.h"

#include "BulletDynamics/Featherstone/btMultiBody.h"
#include "BulletDynamics/Featherstone/btMultiBodyDynamicsWorld.h"
#include "BulletDynamics/Featherstone/btMultiBodyConstraintSolver.h"
#include "BulletDynamics/Featherstone/btMultiBodyLinkCollider.h"
#include "BulletDynamics/Featherstone/btMultiBodyJointLimitConstraint.h"

// Metric axial depth from the current Bullet collision world. This is a sensor
// only: it neither steps the world nor applies forces or changes body transforms.
class btTaskRaycaster {
    btCollisionWorld* m_world;
public:
    explicit btTaskRaycaster(btCollisionWorld* world) : m_world(world) {}

    btScalarArray depths(const btTransform& camera, int width, int height,
                         btScalar fy, btScalar clipNear, btScalar farM,
                         int mask) const {
        btScalarArray result;
        if (!m_world || width <= 0 || height <= 0 || width > 2048 || height > 2048
            || width * height > 1048576 || !std::isfinite(fy) || fy <= 0
            || !std::isfinite(clipNear) || clipNear < 0
            || !std::isfinite(farM) || farM <= clipNear) return result;
        result.resize(width * height);
        const btVector3 origin = camera.getOrigin();
        const btMatrix3x3& rotation = camera.getBasis();
        for (int y = 0; y < height; ++y) {
            for (int x = 0; x < width; ++x) {
                // Pixel centres, top row first, optical axis along camera -Z.
                // Keep rays unnormalised: the segment fraction gives axial Z.
                const btVector3 local((btScalar(x) + btScalar(.5) - btScalar(width) / 2) / fy,
                                      -(btScalar(y) + btScalar(.5) - btScalar(height) / 2) / fy,
                                      -1);
                const btVector3 direction = rotation * local;
                const btVector3 from = origin + clipNear * direction;
                const btVector3 to = origin + farM * direction;
                btCollisionWorld::ClosestRayResultCallback hit(from, to);
                hit.m_collisionFilterMask = mask;
                m_world->rayTest(from, to, hit);
                result[y * width + x] = hit.hasHit()
                    ? clipNear + (farM - clipNear) * hit.m_closestHitFraction
                    : farM;
            }
        }
        return result;
    }
};


// Exact support acceleration over a separately certified convex-hull graph.
// Input coordinates remain original mesh vertices. No HullComputer quantisation,
// geometric simplification, mass/inertia change or body-pose update occurs here.
class btTaskGraphHull : public btConvexHullShape {
    btAlignedObjectArray<int> m_offsets, m_neighbors;
    mutable int m_cachedVertex = 0;
    mutable int m_lastVisits = 0;
public:
    btTaskGraphHull() : btConvexHullShape() {
        // Force Bullet's generic virtual support path; the HULL fast path scans
        // all points non-virtually and would bypass this exact graph search.
        m_shapeType = CUSTOM_POLYHEDRAL_SHAPE_TYPE;
    }
    bool setGraph(const int* offsets, int offsetCount, const int* neighbors, int neighborCount) {
        const int n=getNumPoints();
        if(n<4 || !offsets || !neighbors || offsetCount!=n+1 || offsets[0]!=0 || offsets[n]!=neighborCount) return false;
        for(int i=0;i<n;i++)if(offsets[i]<0 || offsets[i]>=offsets[i+1] || offsets[i+1]>neighborCount)return false;
        for(int i=0;i<neighborCount;i++)if(neighbors[i]<0 || neighbors[i]>=n)return false;
        btAlignedObjectArray<int> seen,queue;seen.resize(n,0);queue.push_back(0);seen[0]=1;
        for(int k=0;k<queue.size();k++){const int v=queue[k];for(int e=offsets[v];e<offsets[v+1];e++){const int next=neighbors[e];if(!seen[next]){seen[next]=1;queue.push_back(next);}}}
        if(queue.size()!=n)return false;
        m_offsets.resize(offsetCount);m_neighbors.resize(neighborCount);
        for(int i=0;i<offsetCount;i++)m_offsets[i]=offsets[i];
        for(int i=0;i<neighborCount;i++)m_neighbors[i]=neighbors[i];
        m_cachedVertex=0;return true;
    }
    btVector3 localGetSupportingVertexWithoutMargin(const btVector3& direction) const override {
        if(m_offsets.size()!=getNumPoints()+1)return btConvexHullShape::localGetSupportingVertexWithoutMargin(direction);
        const btVector3 scaled=direction*m_localScaling;
        int vertex=m_cachedVertex;btScalar best=m_unscaledPoints[vertex].dot(scaled);m_lastVisits=1;
        for(int count=0;count<getNumPoints();count++){
            int next=vertex;
            for(int e=m_offsets[vertex];e<m_offsets[vertex+1];e++){
                const int candidate=m_neighbors[e];const btScalar value=m_unscaledPoints[candidate].dot(scaled);m_lastVisits++;
                if(value>best){best=value;next=candidate;}
            }
            if(next==vertex){m_cachedVertex=vertex;return m_unscaledPoints[vertex]*m_localScaling;}
            vertex=next;
        }
        // A certified convex graph cannot cycle under strict improvement.
        return btConvexHullShape::localGetSupportingVertexWithoutMargin(direction);
    }
    void batchedUnitVectorGetSupportingVertexWithoutMargin(const btVector3* directions,btVector3* out,int count) const override {
        for(int i=0;i<count;i++)out[i]=localGetSupportingVertexWithoutMargin(directions[i]);
    }
    btVector3 support(const btVector3& direction) const {return localGetSupportingVertexWithoutMargin(direction);}
    btVector3 bruteSupport(const btVector3& direction) const {return btConvexHullShape::localGetSupportingVertexWithoutMargin(direction);}
    int supportVisits() const {return m_lastVisits;}
};
