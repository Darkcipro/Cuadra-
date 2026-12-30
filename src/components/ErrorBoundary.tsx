import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let readable = 'Ocurrió un problema inesperado al cargar la información.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        if (parsed.error.includes('Quota exceeded')) {
          readable =
            'Se alcanzó el límite diario gratuito de la base de datos. Intenta nuevamente mañana después de la medianoche (hora del Pacífico).';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          readable =
            'No tienes permisos suficientes para esta operación o tu sesión expiró. Vuelve a iniciar sesión.';
        } else if (parsed.error.toLowerCase().includes('offline') || parsed.error.toLowerCase().includes('network')) {
          readable = 'Sin conexión a internet. Verifica tu red e intenta recargar la aplicación.';
        }
      }
    } catch {
      if (error.message && !error.message.includes('{') && error.message.length < 180) {
        readable = error.message;
      }
    }
    return { hasError: true, errorMessage: readable };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught:', error.name, errorInfo.componentStack ? 'render error' : '');
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
            <h1 className="text-xl font-semibold text-slate-900">
              Algo salió mal
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3D26] rounded-lg transition-colors"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
