/** The map of the studio. Pure data, so server components can build pages and metadata from it. */
export interface ToolInfo { id: string; title: string; about: string }
export interface ModuleInfo { id: string; title: string; tex: string; about: string; tools: ToolInfo[] }
const t = (id: string, title: string, about: string): ToolInfo => ({ id, title, about });

export const MODULES: ModuleInfo[] = [
  { id: 'plotter', title: 'Function plotter', tex: 'y=f(x)', about: 'Draw functions, surfaces and curves', tools: [
    t('functions', '2D functions', 'Plot several functions at once, including piecewise ones, with sliders for any parameter.'),
    t('implicit', 'Implicit equations', 'Draw every point that satisfies an equation in x and y.'),
    t('parametric', 'Parametric curves', 'Trace x(t), y(t) and follow the moving point.'),
    t('polar', 'Polar curves', 'Draw r as a function of the angle.'),
    t('surface', '3D surfaces', 'Rotate z = f(x, y) or a parametric surface.'),
    t('curve3d', '3D curves', 'Trace a curve through space.') ] },
  { id: 'linear', title: 'Linear algebra', tex: 'A\\mathbf v=\\lambda\\mathbf v', about: 'Vectors, matrices, eigenvalues, SVD and PCA', tools: [
    t('vectors', 'Vectors and dot product', 'Drag two vectors to see their sum, angle and projection.'),
    t('cross', 'Cross product', 'See the vector perpendicular to two others in 3D.'),
    t('matrix', 'Matrix transformations', 'Watch a 2×2 matrix bend the whole plane.'),
    t('matrix3d', '3D transformations', 'Apply a 3×3 matrix to a cube and find its real eigenvectors.'),
    t('eigen', 'Eigenvalues and eigenvectors', 'Turn a vector until the matrix no longer changes its direction.'),
    t('svd', 'Singular value decomposition', 'Split any matrix into a rotation, a stretch and a rotation.'),
    t('pca', 'Principal component analysis', 'Find the direction in which data varies the most.') ] },
  { id: 'calculus', title: 'Calculus', tex: '\\int_a^b f(x)\\,dx', about: 'Limits, derivatives, integrals and series', tools: [
    t('limits', 'Limits', 'Test a limit with a table, a graph and an epsilon band.'),
    t('derivative', 'Derivatives and tangent lines', 'Slide a tangent line and watch secants close in on it.'),
    t('integral', 'Integrals and Riemann sums', 'Fill the area under a curve and compare five rules.'),
    t('taylor', 'Taylor series', 'Build a polynomial that hugs a function near one point.'),
    t('fourier', 'Fourier series', 'Rebuild a periodic function from sines and cosines.') ] },
  { id: 'odes', title: 'Differential equations', tex: "y'=f(t,y)", about: 'Slope fields, phase portraits, ODE and PDE solvers', tools: [
    t('slope', 'Slope fields', 'Tap anywhere to draw the solution through that point.'),
    t('phase', 'Phase portraits', 'Explore a planar system, its flow and its equilibria.'),
    t('systems', 'ODE systems', 'Solve pendulum, epidemic, predator and Lorenz models.'),
    t('pde', 'PDE demonstrations', 'Watch heat spread, waves travel and a membrane vibrate.') ] },
  { id: 'numerical', title: 'Numerical methods', tex: 'x_{n+1}=x_n-\\tfrac{f(x_n)}{f\'(x_n)}', about: 'Root finding, time stepping and matrix factorisations', tools: [
    t('newton', 'Newton-Raphson', 'Follow tangent lines down to a root, one step at a time.'),
    t('bisection', 'Bisection and secant', 'Trap a root between two signs and compare the speed of convergence.'),
    t('steppers', 'Euler and Runge-Kutta', 'Compare step-by-step methods against the true solution.'),
    t('gauss', 'Gaussian elimination', 'Reduce a linear system row by row.'),
    t('lu', 'LU decomposition', 'Factor a matrix into triangles, with pivoting.'),
    t('qr', 'QR decomposition', 'Straighten the columns of a matrix with Gram-Schmidt.') ] },
  { id: 'stats', title: 'Probability and statistics', tex: 'P(X\\le x)', about: 'Distributions, intervals, regression and correlation', tools: [
    t('distributions', 'Probability distributions', 'Normal, binomial, Poisson and six more, with shaded probabilities.'),
    t('describe', 'Histograms and box plots', 'Summarise your own numbers or a simulated sample.'),
    t('confidence', 'Confidence intervals', 'Draw many samples and count how many intervals catch the truth.'),
    t('regression', 'Regression', 'Fit a line or a curve to points that you can add yourself.'),
    t('correlation', 'Correlation', 'See what a given correlation looks like, and when it misleads.') ] },
  { id: 'geometry', title: 'Geometry', tex: 'a^2+b^2=c^2', about: 'Triangles, solids, transformations and computational geometry', tools: [
    t('triangle', 'Triangle centres', 'Drag the corners and watch the centres line up.'),
    t('coordinate', 'Lines and circles', 'Distance, midpoint, slope and intersections on the plane.'),
    t('transform', 'Transformations', 'Rotate, reflect, scale and shear a shape.'),
    t('solids', '3D solids', 'Turn solids around and see their volume and surface area.'),
    t('hull', 'Convex hull', 'Stretch a band around a set of points.'),
    t('voronoi', 'Voronoi and Delaunay', 'Divide the plane by nearest point and join the neighbours.') ] },
  { id: 'fractals', title: 'Fractals', tex: 'z\\mapsto z^2+c', about: 'Mandelbrot, Julia, Koch and Sierpinski', tools: [
    t('mandelbrot', 'Mandelbrot set', 'Zoom into the boundary of the most famous fractal.'),
    t('julia', 'Julia sets', 'Change c and watch the whole set reshape.'),
    t('koch', 'Koch snowflake', 'An infinitely long edge around a finite area.'),
    t('sierpinski', 'Sierpinski triangle', 'Remove the middle again and again, or let chance draw it.') ] },
  { id: 'animate', title: 'Animation mode', tex: 'e^{i\\pi}+1=0', about: 'Eight ideas set in motion', tools: [
    t('fourier', 'Fourier epicycles', 'Circles riding on circles draw a square wave.'),
    t('eigen', 'Eigenvectors', 'A turning vector meets the directions a matrix cannot turn.'),
    t('matrix', 'Matrix transformation', 'The plane flows from the identity to your matrix.'),
    t('taylor', 'Taylor approximation', 'Each new term extends the match a little further.'),
    t('descent', 'Gradient descent', 'A point rolls downhill, one step at a time.'),
    t('optimization', 'Optimizer race', 'Gradient descent, momentum, RMSProp and Adam on one landscape.'),
    t('wave', 'Wave equation', 'A drum skin vibrates in one of its modes.'),
    t('complex', 'Complex numbers', 'Multiply by turning, and watch a function bend the plane.') ] },
  { id: 'research', title: 'Research mode', tex: '\\hat\\theta=\\arg\\min_\\theta', about: 'Parameter sweeps, model fitting and exact algebra', tools: [
    t('sweep', 'Parameter sweep', 'Vary one parameter and compare the whole family of curves.'),
    t('fit', 'Fit your data', 'Fit any formula to your own data, with standard errors and residuals.'),
    t('algebra', 'Exact algebra', 'Differentiate, integrate, solve and expand symbolically.') ] },
];
export const findTool = (m: string, id: string) => { const mod = MODULES.find((q) => q.id === m), tool = mod?.tools.find((q) => q.id === id); return mod && tool ? { mod, tool } : null; };
export const toolPath = (m: string, id: string) => `/${m}/${id}`;
